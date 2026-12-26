"""Run actual React hook in headless Chromium against running Auth/Firestore emulators.
Requirements: Python playwright, Chromium, FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST.
Baseline invocation --expect-bug demonstrates the pre-fix missing day. No production config.
"""
import argparse, os, pathlib, subprocess, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser();parser.add_argument('--expect-bug',action='store_true');opts=parser.parse_args()
root=pathlib.Path(__file__).resolve().parent.parent
for key in ('FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST'):
    assert os.environ.get(key,'').startswith('127.0.0.1:')
with tempfile.TemporaryDirectory() as tmp:
    bundle=pathlib.Path(tmp)/'bundle.js'
    subprocess.run(['node',str(root/'scripts/study-day-browser-harness.mjs'),str(bundle)],cwd=root,check=True)
    class Serve(BaseHTTPRequestHandler):
        def log_message(self,*_): pass
        def do_GET(self):
            self.send_response(200)
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Type','application/javascript' if self.path=='/bundle.js' else 'text/html')
            self.end_headers()
            self.wfile.write(bundle.read_bytes() if self.path=='/bundle.js' else b'<!doctype html><div id="root"></div><script src="/bundle.js"></script>')
    server=ThreadingHTTPServer(('127.0.0.1',0),Serve)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page()
        page.on('pageerror',lambda error:print('browser error:',error,flush=True))
        page.goto(f'http://127.0.0.1:{server.server_port}')
        page.wait_for_function('!!window.fixture')
        ev=page.evaluate
        ev("fixture.login('a')")
        yesterday,today=ev('[fixture.yesterday,fixture.day]')
        ev("fixture.fakeTime(fixture.yesterday+'T23:59:56+01:00'); fixture.markYesterday(); fixture.mount()")
        page.wait_for_function("window.mounted==='study-day-browser-a'")
        assert ev('fixture.readDay(fixture.yesterday)')['day']==yesterday
        assert ev('fixture.readDay()') is None
        page.wait_for_timeout(5400)
        if opts.expect_bug:
            ev("fixture.signal('focus')")
            ev('fixture.open()')
            for _ in range(15):
                if ev('fixture.readPaper()')==today: break
                page.wait_for_timeout(100)
            assert ev('fixture.readPaper()')==today
            assert ev('fixture.readDay()') is None
            print('Reproduced: same mounted hook crossed Lagos midnight, actual fixture paper evidence exists, new study day missing.',flush=True)
        else:
            # A visible but idle tab and reconnect alone must not create a
            # second active day. A genuine pointer gesture then qualifies it.
            assert ev('fixture.readDay()') is None
            ev("fixture.signal('online');window.dispatchEvent(new PointerEvent('pointerdown'))")
            page.wait_for_timeout(300)
            assert ev('fixture.readDay()') is None
            page.locator('main').click()
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            first=ev('fixture.readDay()')
            assert first and first['day']==today,first
            ev("fixture.signal('focus'); fixture.signal('pageshow'); fixture.signal('online'); fixture.visibility(true)")
            ev('fixture.open()')
            ev('fixture.open()')
            page.wait_for_timeout(300)
            assert ev('fixture.readPaper()')==today
            assert ev('fixture.readDay()')==first
            # Separate accounts; hidden/offline mount cannot record activity.
            ev('fixture.logout()')
            ev("fixture.realTime(); fixture.connectivity(false); fixture.visibility(false)")
            ev("fixture.login('b')")
            ev('fixture.mount()')
            page.wait_for_function("window.mounted==='study-day-browser-b'")
            page.wait_for_timeout(250)
            assert ev('fixture.readDay()') is None
            ev('fixture.connectivity(true)')
            page.wait_for_timeout(250)
            assert ev('fixture.readDay()') is None
            ev('fixture.visibility(true)')
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            second=ev('fixture.readDay()')
            assert second and second['day']==today
            # A mounted offline account on paper open can record only when real
            # immutable evidence is accepted, even if no focus/online event fires.
            ev('fixture.logout()');ev('fixture.network(false)');ev("fixture.login('c')");ev('fixture.mount()')
            page.wait_for_function("window.mounted==='study-day-browser-c'")
            page.wait_for_timeout(250);ev('fixture.network(true)');assert ev('fixture.readDay()') is None
            ev('fixture.open()')
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            assert ev('fixture.readDay()')['day']==today
            # Native shell's explicit background/resume pair matters even when
            # WebView visibility remains visible.
            ev('fixture.logout()');ev('fixture.connectivity(false)');ev("fixture.login('d')");ev('fixture.mount()')
            page.wait_for_function("window.mounted==='study-day-browser-d'")
            ev('fixture.nativeActive(false);fixture.connectivity(true);fixture.signal("focus")')
            page.wait_for_timeout(250)
            assert ev('fixture.readDay()') is None
            ev('fixture.nativeActive(true)')
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            assert ev('fixture.readDay()')['day']==today
            # A second idle tab qualifies via a real keystroke, not synthetic
            # activity or the clock. Reconnect retries an already qualified day.
            ev('fixture.logout()');ev("fixture.login('e')")
            ev("fixture.fakeTime(fixture.yesterday+'T23:59:56+01:00');fixture.markYesterday('e');fixture.mount()")
            page.wait_for_function("window.mounted==='study-day-browser-e'")
            page.wait_for_timeout(5400)
            assert ev('fixture.readDay()') is None
            page.keyboard.press('a')
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            assert ev('fixture.readDay()')['day']==today
            ev('fixture.logout()');ev("fixture.realTime();fixture.connectivity(false)");ev("fixture.login('f')");ev('fixture.mount()')
            page.wait_for_function("window.mounted==='study-day-browser-f'")
            assert ev('fixture.readDay()') is None
            ev('fixture.connectivity(true)')
            for _ in range(25):
                if ev('fixture.readDay()'):break
                page.wait_for_timeout(150)
            assert ev('fixture.readDay()')['day']==today
            print('Actual React lifecycle: idle midnight and synthetic input/reconnect do not count; trusted pointer/keyboard qualifies day, already-qualified offline reconnect, focus/resume/paper dedup, hidden/offline recovery, paper-only trigger, native resume event and cross-account switch passed.',flush=True)
        browser.close()
    server.shutdown()
    if not opts.expect_bug:
        subprocess.run(['node','--import','tsx',str(root/'scripts/study-day-browser-harness.mjs'),'--verify-aggregate'],cwd=root,check=True)
