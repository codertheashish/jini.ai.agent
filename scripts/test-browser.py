# Optional real-browser check (Chromium via Playwright for Python). Run it inside the test harness: it seeds sample accounts, then drives /signup, /login, /profile and the Admin accounts table.
# Stubs ONLY the GitHub-backed /api/admin call (GitHub is not available in a sandbox); every other call hits the real backend.
import os, json, hmac, hashlib, time, urllib.request
os.environ['PLAYWRIGHT_BROWSERS_PATH']='/opt/pw-browsers'
from playwright.sync_api import sync_playwright
B='http://localhost:3333'; M='http://127.0.0.1:7799'
def redis(*a):
    r=urllib.request.Request(M,data=json.dumps(list(a)).encode(),method='POST'); return json.loads(urllib.request.urlopen(r).read())['result']
now=int(time.time()*1000); DAY=86400000
def seed():
    # A: trial active with a real device. B: Yearly paid, never launched. C: downloaded, not activated.
    for e,n in [('alpha@example.com','Alpha User'),('beta@example.com','Beta Buyer'),('gamma@example.com','Gamma Download')]:
        redis('SET','user:'+e,json.dumps({'name':n,'at':now-5*DAY})); redis('SADD','idx:users',e)
    did='ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12'
    redis('SET','acct:alpha@example.com',json.dumps({'email':'alpha@example.com','deviceId':did,'deviceAt':now-DAY,'subscription':'none','status':'trial','start':now-DAY,'expiry':now+6*DAY})); redis('SADD','idx:accts','alpha@example.com')
    redis('SET','devmeta:'+did,json.dumps({'name':'PC-Alpha','os':'Windows 11','appVersion':'2.4.1','activatedAt':now-DAY,'firstSeen':now-DAY,'lastSeen':now-600000,'usage':{'conversations':7,'messages':31,'days':{}}}))
    redis('SET','sub:beta@example.com',json.dumps({'email':'beta@example.com','plan':'yearly','kind':'prepaid','status':'active','amountMinor':30000,'currency':'INR','startedAt':now-2*DAY,'currentEnd':now+363*DAY,'lastPaymentId':'p1','periods':1,'priceVersion':2})); redis('SADD','idx:subs','beta@example.com')
    redis('SET','dl:d1',json.dumps({'id':'d1','email':'gamma@example.com','os':'windows','at':now-3600000,'exp':now+10*DAY,'status':'issued','stamped':True})); redis('LPUSH','dl:user:gamma@example.com','d1'); redis('LPUSH','idx:dl','d1'); redis('SADD','idx:dlusers','gamma@example.com')
seed()
os.makedirs('/tmp/shots',exist_ok=True); res=[]
def check(name,cond,extra=''):
    res.append(bool(cond)); print(('PASS  ' if cond else 'FAIL  ')+name+('' if cond else '  -> '+str(extra)[:200]))
with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox']); ctx=br.new_context(viewport={'width':1100,'height':900}); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    print('--- Sign up page (real Chromium)')
    pg.goto(B+'/signup'); pg.wait_for_selector('#n')
    check('page shows Full name, Email, Password and the requirements below the password', all(pg.get_by_text(t).count() for t in ['Full name','Email address','Password']) and pg.locator('#pw-rules li').count()==3)
    check('Google option is present', pg.get_by_text('Continue with Google').count()==1)
    pg.fill('#p','ab12'); li=pg.locator('#pw-rules li').all_inner_texts()
    check('typing "ab12": numbers tick, length and symbols do not', '✓' in li[1] and '✓' not in li[0] and '✓' not in li[2], li)
    check('password is hidden, the eye shows it, then hides it', pg.locator('#p').get_attribute('type')=='password' and (pg.click('button.eye') or True) and pg.locator('#p').get_attribute('type')=='text' and (pg.click('button.eye') or True) and pg.locator('#p').get_attribute('type')=='password')
    pg.screenshot(path='/tmp/shots/signup.png')
    pg.click('button.btn.p'); pg.wait_for_timeout(400)
    check('submitting an incomplete form shows clear messages and sends nothing', 'Enter your full name' in pg.inner_text('body') and 'Enter your email address' in pg.inner_text('body') and 'Password needs' in pg.inner_text('body'))
    pg.fill('#n','Browser Tester'); pg.fill('#e','Browser.Tester@Example.com'); pg.fill('#p','Br0wser#Pass2!')
    check('all rules tick for a strong password', pg.locator('#pw-rules li').all_inner_texts().count('')==0 and all('✓' in t for t in pg.locator('#pw-rules li').all_inner_texts()))
    pg.click('button.btn.p'); pg.wait_for_url('**/login?registered=1', timeout=8000)
    pg.wait_for_timeout(500)
    check('successful sign-up redirects to Login with an "Account created" notice', 'Account created' in pg.inner_text('body'))
    print('--- Login page')
    print('   debug link:', pg.get_by_role('link',name='Continue with Google').count(), 'code' in pg.inner_text('body').lower(), [w for w in pg.inner_text('body').lower().split() if 'code' in w]); print('   debug counts:', pg.locator('input[type=email]').count(), pg.locator('input[type=password]').count(), pg.get_by_text('Continue with Google').count(), repr(pg.inner_text('body')[:300]))
    check('login has email + password, Google, and NO code/OTP wording', pg.locator('input[type=email]').count()==1 and pg.locator('input[type=password]').count()==1 and pg.get_by_role('link',name='Continue with Google').count()==1 and not __import__('re').search(r'\b(otp|one-time|6-digit|verification code)\b', pg.inner_text('body').lower()))
    pg.fill('#e','browser.tester@example.com'); pg.fill('#pw','wrong#Pass12!'); pg.click('button.btn.p'); pg.wait_for_timeout(700)
    check('wrong password: clear message, stays on the page', 'Email or password is incorrect' in pg.inner_text('body') and '/login' in pg.url)
    pg.fill('#pw','Br0wser#Pass2!'); pg.click('button.btn.p'); pg.wait_for_url('**/profile', timeout=8000)
    check('correct password signs in and opens the account page', '/profile' in pg.url)
    pg.wait_for_timeout(800); check('My profile offers "Change password" (account has one)', pg.get_by_text('Change password').count()>=1)
    pg.screenshot(path='/tmp/shots/profile.png')
    cookies={c['name'] for c in ctx.cookies()}; check('a persistent session cookie exists', 'jini_user' in cookies)
    pg.reload(); check('still signed in after reload', '/profile' in pg.url)
    print('--- Admin accounts panel')
    ap=ctx.new_page(); ap.on('pageerror',lambda e:errs.append(str(e))); ap.route('**/api/admin', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps({'screenshots':[], 'tutorials':[], 'downloads':{}}))); lr=ctx.request.post(B+'/api/admin/login', data={'password':'test-admin-pass-123'}, headers={'Origin':B}); print('   real admin login:', lr.status); ap.goto(B+'/admin'); ap.wait_for_timeout(1500)
    ap.wait_for_timeout(1200);  ap.screenshot(path='/tmp/shots/admin_after_login.png'); ap.click('text=Accounts and devices'); ap.wait_for_selector('table.dt', timeout=8000); body=ap.inner_text('body')
    check('lists registered, trial, paid and downloaded accounts', all(x in body for x in ['alpha@example.com','beta@example.com','gamma@example.com','browser.tester@example.com']))
    check('status labels: Trial Active, Yearly Active, Downloaded – Not Activated', 'Trial Active · 6 days left' in body or 'Trial Active · 7 days left' in body, body[:200]); check('Yearly Active label', 'Yearly Active · until' in body); check('Downloaded – Not Activated label', 'Downloaded – Not Activated' in body)
    check('real device details shown: name, platform, device ID, app version, usage', all(x in body for x in ['PC-Alpha','Windows','ID ab12cd34ef56ab12','app 2.4.1','7 conversations']))
    check('paid-but-not-launched customer is listed with the right status', 'Paid · not downloaded yet' in body)
    check('no stray "no activation slot" warning on the accounts that never had that problem', 'no activation slot' not in body)
    ap.screenshot(path='/tmp/shots/admin.png', full_page=True)
    check('no JavaScript errors in any page', not errs, errs)
    br.close()
print('\n%d passed, %d failed'%(sum(res),len(res)-sum(res)))
