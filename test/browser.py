import os, subprocess, json
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
data=subprocess.check_output(['node',str(root/'test/check.mjs')])
external=[]
def verify_links(article,address):
    links=article.locator('nav a').evaluate_all('els=>els.map(a=>[a.dataset.link,a.href,a.target,a.rel])')
    assert len(links)==4
    expected={
        'listing':('/search',{'q':address+' for rent (site:zillow.com OR site:realtor.com OR site:redfin.com OR site:apartments.com)'}),
        'commute':('/maps/dir/',{'api':'1','origin':address,'destination':'2800 W Grand Blvd, Detroit, MI 48202','travelmode':'driving'}),
        'map':('/maps/search/',{'api':'1','query':address}),
        'search':('/search',{'q':address+' rental'})
    }
    for key,href,target,rel in links:
        url=urlsplit(href)
        assert (url.scheme,url.netloc,url.fragment)==('https','www.google.com','')
        path,params=expected.pop(key)
        assert url.path==path and sorted(parse_qsl(url.query,keep_blank_values=True))==sorted(params.items())
        assert target=='_blank' and {'noopener','noreferrer'}<=set(rel.split())
    assert not expected

def serve(route):
    if not route.request.url.startswith('https://test.invalid/'):
        external.append(urlsplit(route.request.url).netloc)
        return route.abort()
    path=route.request.url.split('https://test.invalid/')[-1]
    if path=='inventory':
        return route.fulfill(body=data,content_type='application/json')
    if path not in ('','app.js','style.css','model.js'):return route.abort()
    route.fulfill(path=root/'public'/(path or 'index.html'))
shots=Path('/tmp/housing-ui')
shots.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME'),headless=True)
    print('Chromium',b.version)
    for width in [360,412,1280]:
        p=b.new_page(viewport={'width':width,'height':850},is_mobile=width<600,has_touch=width<600)
        p.set_default_timeout(4500)
        errors=[]
        p.on('pageerror',lambda exc:errors.append(str(exc)))
        p.route('**/*',serve)
        p.goto('https://test.invalid/')
        def count(n):p.wait_for_function('n=>document.querySelectorAll("article").length===n',arg=n)
        def click(q):p.locator(q).first.click()
        def fits():assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        count(131);fits()
        def shot(name):
            fits()
            if width==412 or name in ('homes','expanded','large-type'): p.screenshot(path=shots/f'{width}-{name}.png')
        def targets(selector):
            sizes=p.locator(selector).evaluate_all('els=>els.map(e=>[e.offsetWidth,e.offsetHeight])')
            assert sizes and min(min(pair) for pair in sizes)>=48,(selector,sizes[:10])
        shot('homes')
        articles=p.locator('article')
        facts=lambda i:articles.nth(i).locator('.facts span').all_text_contents()
        assert facts(0)==['3 bd','2.5 ba','1,750 ft²','Built 1990']
        assert facts(2)[2:]==['Area unknown','Built 1992']
        if width==412:
            assert len(set(articles.first.locator('.facts span').evaluate_all('els=>els.map(e=>e.offsetTop)')))==1
        targets('.bar button,#sort,.chips button,.star,summary')
        cards=p.locator('article').evaluate_all('els=>els.slice(0,5).map(e=>Math.ceil(e.getBoundingClientRect().bottom))')
        print('Card bottoms',width,cards)
        if width==412: assert cards[3]<=850
        p.keyboard.press('Tab')
        assert p.evaluate("document.activeElement.matches(':focus-visible')")
        if width<600:
            for key in ['max','beds','radius']:click('[data-key='+key+']')
            assert p.locator('.chips [aria-pressed=true]').count()==4
            assert p.locator('article').count()>0
            shot('filtered')
            for key in ['radius','beds','max']:click('[data-key='+key+']')
            count(131)
        click('.star');click('#saved');count(1)
        shot('favorites')
        fav=p.locator('.address').first.text_content()
        changed=json.loads(data)
        changed['homes']=[x for x in changed['homes'] if x['address']!=fav]
        def delayed(route):
            route.fulfill(json=changed,headers={'X-Refresh-State':'delayed'})
        p.route('**/inventory',delayed)
        p.reload();count(1);fits()
        assert p.locator('.address').first.text_content()==fav
        assert p.locator('.change').first.text_content()=='No longer observed'
        shot('missing')
        assert 'Refresh delayed' in p.locator('#stamp').text_content()
        p.unroute('**/inventory',delayed)
        p.reload();count(1)
        assert p.locator('.address').first.text_content()==fav
        # The native open property changes before the queued toggle event.
        p.locator('details').first.evaluate("d=>d.addEventListener('toggle',()=>window.sawOpen=d.open,{once:true})")
        click('summary');assert p.locator('details[open]').count()==1
        p.wait_for_function('window.sawOpen===true')
        targets('details[open] a')
        verify_links(articles.first,fav)
        assert articles.first.locator('.distance').inner_text()=='Preferred distance · 8.0 mi straight-line'
        assert 'Built' not in articles.first.locator('.extra').inner_text()
        shot('expanded')
        p.reload();count(1)
        assert p.locator('details[open]').count()==1
        click('#saved');count(131)
        click('[data-key=targets]');count(328)
        click('[data-key=targets]');click('[data-key=radius]');count(86)
        click('#filters');fits()
        targets('dialog button,dialog select,dialog input[type=number],.check')
        shot('sheet')
        p.locator('[name=min]').fill('4000')
        p.locator('[name=max]').fill('3000')
        assert not p.locator('form').evaluate('f=>f.checkValidity()')
        p.locator('[name=min]').fill('3000')
        click('#apply')
        assert p.locator('article').count()>0
        assert set(p.locator('.price strong').all_text_contents())=={'$3,000'}
        click('#filters');click('dialog .reset');count(131)
        p.select_option('#sort','sqft')
        p.evaluate('scrollTo(0,850)');p.wait_for_timeout(100)
        p.reload();count(131);p.wait_for_function('scrollY>750')
        assert p.input_value('#sort')=='sqft'
        p.evaluate('scrollTo(0,0)')
        click('#filters');p.select_option('[name=district]','Other District');click('#apply');count(197)
        click('#saved');count(1);click('.star');p.wait_for_selector('#empty')
        assert p.inner_text('#empty h2')=='No favorites yet'
        shot('empty-favorites')
        click('#empty .reset');count(131)
        click('#filters');p.fill('[name=min]','9000');click('#apply');count(0)
        assert p.inner_text('#empty h2')=='No matching homes'
        shot('empty-results')
        click('#empty .reset');count(131)
        long=json.loads(data)
        long['snapshot']='2025-01-01'
        long['homes'][0].update(address='101 Sample Avenue, Upper Unit, Example Township, MI 48000',district='Sample Township Community School District',confidence='review',priceChange='Down',previous=3100)
        unit="112 O'Brien & Lake St, Unit #2+A, Troy, MI 48084"
        long['homes'][1].update(address=unit,year=None,band='extended',miles=21.5)
        long['homes'][2].update(address='',sqft=None,year=None,miles=None,band='unknown')
        long['homes'][3].update(band='lower',miles=26)
        p.route('**/inventory',lambda route:route.fulfill(json=long))
        p.reload();count(131)
        assert 'Stale' in p.inner_text('#stamp')
        assert 'Verify boundary' in p.locator('.district').first.inner_text()
        assert '$3,100' in p.locator('.change').first.inner_text()
        unit_card=articles.filter(has_text=unit)
        verify_links(unit_card,unit)
        assert unit_card.locator('.facts span').last.text_content()=='Year unknown'
        assert unit_card.locator('.distance').text_content()=='Extended distance · 21.5 mi straight-line'
        missing=articles.filter(has_text='Area & year unknown')
        assert missing.count()==1 and missing.locator('nav').count()==0
        assert missing.locator('.distance').text_content()=='Distance unknown'
        assert 'Beyond 25 mi · 26.0 mi straight-line' in p.locator('.distance').all_text_contents()
        shot('long')
        p.add_style_tag(content=':root{font-size:150% !important}')
        assert p.evaluate("getComputedStyle(document.documentElement).fontSize")=='24px'
        shot('large-type')
        articles.first.locator('nav').scroll_into_view_if_needed()
        targets('details[open] a')
        shot('large-actions')
        assert p.locator('.price strong').first.evaluate('e=>e.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(e).lineHeight))')
        assert p.locator('#filters').evaluate("e=>e.offsetTop===document.querySelector('#sort').offsetTop")
        p.route('**/inventory',lambda route:route.fulfill(status=403))
        p.reload();p.wait_for_selector('#failure');count(0)
        shot('failure')
        assert not external,external
        assert not errors,errors
        print('PASS property facts, bands, URL isolation, unit encoding and no external requests')
        print(width,'PASS')
        p.close()
    b.close()
