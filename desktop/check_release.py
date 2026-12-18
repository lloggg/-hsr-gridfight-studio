"""Exercise the packaged Win32 program and its embedded page in an isolated WebView2 profile."""
import argparse
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from playwright.sync_api import sync_playwright

def stop(proc):
    callback=ctypes.WINFUNCTYPE(wintypes.BOOL,wintypes.HWND,wintypes.LPARAM)
    @callback
    def close(hwnd,_):
        pid=wintypes.DWORD();ctypes.windll.user32.GetWindowThreadProcessId(hwnd,ctypes.byref(pid))
        if pid.value==proc.pid:ctypes.windll.user32.PostMessageW(hwnd,0x10,0,0)
        return True
    ctypes.windll.user32.EnumWindows(close,0)
    try:proc.wait(8)
    except subprocess.TimeoutExpired:proc.terminate();proc.wait(5)

def attach(pw,exe,profile):
    env={**os.environ,"WEBVIEW2_USER_DATA_FOLDER":str(profile),"WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS":"--remote-debugging-port=0 --remote-debugging-address=127.0.0.1"}
    proc=subprocess.Popen([str(exe)],env=env,cwd=exe.parent)
    try:
        deadline=time.monotonic()+40
        while time.monotonic()<deadline and proc.poll() is None:
            for portfile in profile.rglob("DevToolsActivePort"):
                try:
                    port=portfile.read_text().splitlines()[0]
                    browser=pw.chromium.connect_over_cdp("http://127.0.0.1:"+port,timeout=1800)
                    context=browser.contexts[0]
                    page=context.pages[0] if context.pages else context.wait_for_event("page",timeout=3000)
                    page.wait_for_selector("#add",timeout=10000)
                    page.wait_for_function("document.readyState==='complete' && typeof state !== 'undefined' && typeof results !== 'undefined'",timeout=12000)
                    return proc,browser,page
                except Exception as err: last=err
            time.sleep(.15)
        raise RuntimeError("Could not attach to WebView2: "+str(locals().get("last","no debug endpoint")))
    except BaseException:
        stop(proc);raise

import sys,zipfile,hashlib
from playwright.sync_api import expect
parser=argparse.ArgumentParser(description="Verify the packaged public EXE in a fresh WebView2 profile.")
parser.add_argument("archive",type=Path)
parser.add_argument("--checklist",type=Path,help="Save the clean Markdown checklist exported by the EXE")
args=parser.parse_args()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
 path=Path(tmp);arc=args.archive.resolve();assert hashlib.sha256(arc.read_bytes()).hexdigest()==Path(str(arc)+'.sha256').read_text().split()[0]
 with zipfile.ZipFile(arc) as z:
  assert z.testzip() is None and len([x for x in z.namelist() if x.endswith('.exe')])==1
  exe=Path(z.extract('入画奇航配队计算器.exe',path));assert len(list(path.iterdir()))==1
 profile=path/'profile';proc,b,page=attach(pw,exe,profile)
 try:
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  assert page.url=='https://app.gridfight.example/index.html'
  page.context.set_offline(True)
  assert page.locator('#preset').count()==0 and page.evaluate('state.team.length')==0
  assert page.evaluate('state.options.enemyMode')=='encounter'
  assert page.evaluate("Object.keys(DB.encounters.monsters).length")==241
  page.click('nav [data-tab="releaseNotes"]')
  expect(page.locator("#notesTitle")).to_contain_text("v0.3.0")
  assert page.locator(".notes-paper h3").count()==6
  expect(page.locator("#releaseNotes")).to_contain_text("35 AV")
  assert not page.locator("#simulation").is_visible()
  page.click('[data-jump="note6"]')
  expect(page.locator("#note6")).to_be_in_viewport()
  page.click('.notes-end [data-jump="simulation"]')
  expect(page.locator("#simulation")).to_be_visible()
  credit=page.locator("footer.project-watermark")
  expect(credit).to_have_text("lloggg")
  assert credit.evaluate("el=>getComputedStyle(el).position==='static' && getComputedStyle(el).textAlign==='right'")
  cal=page.locator('[data-tab="calibration"]');cal.click()
  items=page.evaluate('JSON.parse(document.querySelector("#calibrationData").textContent)')
  assert len(items)==len({x['id'] for x in items})==1647
  assert all(x['ask'] and x['current'] for x in items)
  page.click('#calNext');assert page.locator('#calPage').inner_text().startswith('2 /')
  page.select_option('#calLevel','2');page.fill('#calSearch','淬刀');expect(page.locator('#calDetail h3')).to_contain_text('千冶')
  page.click('#calBook')
  book=page.frame_locator('#handbookFrame');expect(book.locator('#page')).to_contain_text('淬刀')
  assert book.locator('#bookData').evaluate("el=>JSON.parse(el.textContent).entries.length")==999
  assert book.locator('figure img').first.evaluate('i=>i.complete && i.naturalWidth>0')
  page.click('#closeHandbook')
  def export(button,dest):
   with page.expect_download() as d:page.click(button)
   d.value.save_as(dest)
  export('#calMarkdown',path/'checklist.md')
  md=(path/'checklist.md').read_text(encoding='utf8');assert md.count('\n## ')==len(items)
  if args.checklist:shutil.copyfile(path/'checklist.md',args.checklist)
  page.fill('[data-answer="observed"]','并列目标 B，42 AV');page.fill('[data-answer="evidence"]','录像 00:42');
  page.select_option('[data-answer="status"]','待复核')
  export('#calExport',path/'answers.json');data=json.loads((path/'answers.json').read_bytes());assert len(data['records'])==1
  cal.click();page.select_option('#calState','待复核');assert page.locator('#calList button').count()==1
  page.locator('#calFile').set_input_files(dict(name='bad.json',mimeType='application/json',buffer=b'{"version":99}'));expect(page.locator('#calNotice')).to_contain_text('导入失败')
  page.locator('[data-tab="simulation"]').click()
  for uid in [130702,132102,130802]:
   page.click('#add');page.click(f'[data-choose="{uid}"]')
  assert page.evaluate('results[0].total')>0 and not page.locator('#conditions #dance0').count()
  page.select_option('#enemyCount','3')
  assert page.locator('#enemyForm .enemy-card').count()==3
  assert page.evaluate('results[0].line.at(-1).enemies.length>=3 && results[0].total>0')
  page.select_option('#enemyMode','dummy')
  assert page.evaluate('results[0].enemyMode==="dummy" && results[0].total>0')
  page.select_option('#enemyMode','encounter')
  total=page.evaluate('results[0].total')
  page.click('nav [data-tab="releaseNotes"]')
  page.click('nav [data-tab="simulation"]')
  assert page.evaluate('results[0].total')==total and total>0
  page.click('[data-trait="101002"]');page.select_option('#dance0','132102');assert page.evaluate('state.builds[0].cfg.dancers[0]')==132102;page.click('#closeTrait')
  assert not errors,errors
 finally:stop(proc)
 proc,b,page=attach(pw,exe,profile)
 try:
  page.locator('[data-tab="calibration"]').click();page.fill('#calSearch','forge-tie');expect(page.locator('[data-answer="evidence"]')).to_have_value('录像 00:42')
  data['records']['forge-tie']['observed']='追加实测 45 AV';data['records']['queue-order']={'status':'采集中','observed':'同帧'}
  page.on('dialog',lambda d:d.accept());page.locator('#calFile').set_input_files(dict(name='ok.json',mimeType='application/json',buffer=json.dumps(data).encode()))
  expect(page.locator('[data-answer="observed"]')).to_have_value('追加实测 45 AV')
  page.fill('#calSearch','queue-order');expect(page.locator('[data-answer="observed"]')).to_have_value('同帧')
  data['records']={'gear-35030506':{'status':'采集中','observed':'旧版核验值'}}
  page.locator('#calFile').set_input_files(dict(name='archive.json',mimeType='application/json',buffer=json.dumps(data).encode()))
  page.fill('#calSearch','');page.select_option('#calGroup','v0.2.0 归档')
  expect(page.locator('[data-answer="observed"]')).to_have_value('旧版核验值')
  export('#calExport',path/'merged.json')
  assert len(json.loads((path/'merged.json').read_bytes())['records'])==3
  assert page.evaluate('state.team.length')==3
 finally:stop(proc)
 print('PASS: actual public ZIP and isolated EXE offline; catalog',len(items),'entries; article, filters, Markdown, JSON merge/rejection, persistence, combat and dancers.')
