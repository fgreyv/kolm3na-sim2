#!/usr/bin/env python3
"""Pruebas de navegador (Chromium headless) del sitio kolm3na-sim2.

Uso:
  PLAYWRIGHT_BROWSERS_PATH=/home/hermes/.cache/ms-playwright \
    /home/hermes/pipelines/shared/venv/bin/python tests/test_site.py
"""
import functools
import http.server
import json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
FAILS = []
PASSES = []


def check(cond, msg):
    if cond:
        PASSES.append(msg)
        print("  ok  " + msg)
    else:
        FAILS.append(msg)
        print("FAIL  " + msg)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class Server(socketserver.TCPServer):
    allow_reuse_address = True


def serve():
    httpd = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


PAGES = ["index.html", "inversion.html", "recuperacion.html", "proveedores.html", "soc.html",
         "comite.html", "metodologia.html"]


def main():
    httpd, port = serve()
    base = f"http://127.0.0.1:{port}/"
    errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))

        # ---------- todas las páginas: EN/ES, textos, errores, canvas
        h1_en = {}
        for f in PAGES:
            errors.clear()
            page.goto(base + f + "?lang=en", wait_until="load")
            page.wait_for_timeout(900)
            check(len(errors) == 0, f"{f}: 0 errores de consola (EN) " + str(errors[:2]))
            h1_en[f] = page.locator("h1").first.inner_text()
            empty = page.evaluate("""() => Array.from(document.querySelectorAll('[data-i18n]'))
                .filter(el => !el.textContent.trim()).map(el => el.getAttribute('data-i18n'))""")
            check(len(empty) == 0, f"{f}: todas las claves i18n resueltas (EN) " + str(empty[:4]))
            check(page.title().strip() != "", f"{f}: título de página presente")

            errors.clear()
            page.goto(base + f + "?lang=es", wait_until="load")
            page.wait_for_timeout(900)
            check(len(errors) == 0, f"{f}: 0 errores de consola (ES)")
            h1_es = page.locator("h1").first.inner_text()
            check(h1_es.strip() != h1_en[f].strip(), f"{f}: ES traduce el h1")
            empty = page.evaluate("""() => Array.from(document.querySelectorAll('[data-i18n]'))
                .filter(el => !el.textContent.trim()).map(el => el.getAttribute('data-i18n'))""")
            check(len(empty) == 0, f"{f}: todas las claves i18n resueltas (ES) " + str(empty[:4]))

        # ---------- móvil: sin scroll horizontal
        mctx = browser.new_context(viewport={"width": 375, "height": 800})
        mpage = mctx.new_page()
        for f in PAGES:
            mpage.goto(base + f + "?lang=es", wait_until="load")
            mpage.wait_for_timeout(700)
            ov = mpage.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(ov <= 0, f"{f}: sin desborde horizontal en móvil ({ov})")
        mctx.close()

        # ---------- módulo 1: cartera de controles
        page.goto(base + "inversion.html?lang=es", wait_until="load")
        page.wait_for_timeout(1000)
        check(page.locator("#tbl-all tbody tr").count() == 14, "inversión: catálogo de 14 controles")
        sel0 = page.locator("#tbl-sel tbody tr").count()
        ale0 = page.inner_text("#m-ale")
        resid0 = page.inner_text("#m-resid")
        check(sel0 > 0 and ale0.startswith("$") and resid0.startswith("$"), "inversión: métricas y cartera con valores")
        check(page.locator("#tbl-sel tbody tr").count() >= 5, "inversión: al menos 5 controles seleccionados en el escenario base")
        page.click('button.preset[data-preset="pyme"]')
        page.wait_for_timeout(500)
        check(page.inner_text("#m-ale") != ale0 and page.inner_text("#m-resid") != resid0, "inversión: el preset PYME recalcula")
        blank = page.evaluate("""() => { const c = document.getElementById('chart-curve');
            const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4000) if (d[i]>0) n++; return n; }""")
        check(blank > 5, "inversión: la curva de riesgo residual se dibuja")
        with page.expect_download() as dl:
            page.click("#btn-csv")
        d = dl.value
        check(d.suggested_filename == "kolm3na-cartera.csv" and pathlib.Path(d.path()).stat().st_size > 100, "inversión: descarga CSV")
        with page.expect_download() as dl2:
            page.click("#btn-png")
        check(dl2.value.suggested_filename == "kolm3na-cartera.png", "inversión: descarga PNG")

        # ---------- módulo 2: recuperación
        page.goto(base + "recuperacion.html?lang=es", wait_until="load")
        page.wait_for_timeout(1000)
        check(page.locator("#tbl-cmp tbody tr").count() == 6, "recuperación: tabla antes/después con 6 filas")
        p95 = page.inner_text("#m-p95")
        pay = page.inner_text("#m-pay")
        check(pay == "35%", "recuperación: escenario base paga rescate el 35% de las veces: " + pay)
        page.click('button.preset[data-preset="solid"]')
        page.wait_for_timeout(600)
        check(page.inner_text("#m-p95") != p95, "recuperación: preset inmutable+ensayos cambia el p95")
        check(page.inner_text("#m-pay") == "0%", "recuperación: con inmutabilidad no se paga rescate")
        check(page.locator("#tbl-cmp tbody tr").first.inner_text().find("%") != -1, "recuperación: tabla comparativa con deltas")

        # ---------- módulo 3: proveedores
        page.goto(base + "proveedores.html?lang=es", wait_until="load")
        page.wait_for_timeout(1200)
        n0 = page.evaluate("""() => { const c = document.getElementById('net');
            const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4000) if (d[i]>0) n++; return n; }""")
        check(n0 > 5, "proveedores: la red se dibuja en canvas")
        any0 = page.inner_text("#m-any")
        page.click("#btn-year")
        page.wait_for_timeout(500)
        txt = page.inner_text("#year-out")
        check("proveedores" in txt or "%" in txt or "año" in txt.lower() or "procesos" in txt.lower(), "proveedores: simular un año escribe el resultado")
        page.click('button.preset[data-preset="both"]')
        page.wait_for_timeout(900)
        any1 = page.inner_text("#m-any")
        check(any1 != any0, f"proveedores: auditorías+redundancia bajan la probabilidad ({any0} -> {any1})")
        check(int(any1.rstrip("%")) < int(any0.rstrip("%")), "proveedores: la probabilidad mitigada es menor")

        # ---------- módulo 4: SOC
        page.goto(base + "soc.html?lang=es", wait_until="load")
        page.wait_for_timeout(900)
        w0 = page.inner_text("#m-wait")
        check(page.inner_text("#m-rho").endswith("%"), "SOC: utilización en porcentaje")
        page.click('button.preset[data-preset="lean"]')
        page.wait_for_timeout(500)
        check("saturada" in page.inner_text("#status").lower(), "SOC: equipo ajustado satura la cola: " + page.inner_text("#status")[:60])
        page.click('button.preset[data-preset="auto"]')
        page.wait_for_timeout(500)
        check(page.inner_text("#m-wait") != w0, "SOC: automatización 60% cambia la espera")
        check("estable" in page.inner_text("#status").lower(), "SOC: con automatización la cola es estable")

        # ---------- módulo 5: comité
        page.goto(base + "comite.html?lang=es", wait_until="load")
        page.wait_for_timeout(1000)
        for k in ["k-ale", "k-red", "k-resid", "k-ret", "k-cost", "k-v95"]:
            check(page.inner_text("#" + k) not in ("", "—"), f"comité: KPI {k} con valor")
        check(page.locator("#tbl-ops tbody tr").count() == 4, "comité: tabla de modelos con 4 filas")
        check(page.locator("#script li").count() == 5, "comité: guion de 5 pasos")
        check(page.locator("#servicio").count() == 1, "comité: sección del servicio")
        with page.expect_download() as dl:
            page.click("#btn-json")
        data = json.loads(pathlib.Path(dl.value.path()).read_text(encoding="utf-8"))
        check(dl.value.suggested_filename == "kolm3na-comite.json", "comité: descarga JSON")
        check("portfolio" in data and data["portfolio"]["spend_usd"] <= data["inputs"]["budget_usd"], "comité: JSON con cartera dentro del presupuesto")
        check(data["portfolio"]["residual_usd"] < data["inputs"]["expectedAnnualLoss_usd"], "comité: el riesgo residual baja")
        check("recovery" in data and "soc" in data and "suppliers" in data, "comité: JSON con los otros modelos")
        page.fill("#b-ale", "6")
        page.locator("#b-ale").dispatch_event("input")
        page.wait_for_timeout(500)
        check(page.inner_text("#k-ale") == "$6.00 M", "comité: cambiar la exposición recalcula")

        # ---------- portada: enlaces a los módulos
        page.goto(base + "index.html?lang=es", wait_until="load")
        page.wait_for_timeout(400)
        links = page.evaluate("Array.from(document.querySelectorAll('a.go')).map(a => a.getAttribute('href'))")
        for target in ["inversion.html", "recuperacion.html", "proveedores.html", "soc.html", "comite.html"]:
            check(target in links, "portada: enlace a " + target)

        browser.close()

    httpd.shutdown()
    print(f"\n{len(PASSES)} ok · {len(FAILS)} fallos")
    if FAILS:
        print("FALLOS:")
        for f in FAILS:
            print(" -", f)
        sys.exit(1)


if __name__ == "__main__":
    main()
