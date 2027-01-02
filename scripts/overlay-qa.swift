// Local-only WebKit regression test (disposable profile; no real app data).
// Compile: swiftc scripts/overlay-qa.swift -o /tmp/overlay-qa
// Run: /tmp/overlay-qa http://127.0.0.1:8080/ 390 844 dog
import Cocoa
import WebKit
class Runner: NSObject, WKNavigationDelegate {
 let window:NSWindow
 var view:WKWebView!
 var started=false
 let url:URL
 init(_ url:URL,_ width:CGFloat,_ height:CGFloat,_ kind:String){
  self.url=url
  window=NSWindow(contentRect:NSRect(x:-1900,y:-1900,width:width,height:height),styleMask:[.borderless],backing:.buffered,defer:false)
  super.init()
  let config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent()
  config.userContentController.addUserScript(WKUserScript(source:"localStorage.setItem('tagwerk:prefs',JSON.stringify({companion:'\(kind)',welcomeDone:true}));",injectionTime:.atDocumentStart,forMainFrameOnly:true))
  view=WKWebView(frame:NSRect(x:0,y:0,width:width,height:height),configuration:config)
  window.contentView=view;view.navigationDelegate=self
  view.load(URLRequest(url:url))
 }
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
  if started{return};started=true
  Task{@MainActor in do{
   let result=try await view.callAsyncJavaScript("""
   const delay=ms=>new Promise(r=>setTimeout(r,ms));
   const root=document.getElementById('app');
   for(let i=0;i<100&&!root.querySelector('.progress');i++)await delay(50);
   const check=(ok,name)=>{if(!ok)throw Error(name);};
   const box=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
   const equal=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1.1);
   check(root.querySelectorAll('.habit').length>=12,'seed habits loaded');
   const scroll=document.scrollingElement;
   check(scroll.scrollHeight>innerHeight+100,'native document is scrollable');
   const card=root.querySelector('.progress'), pet=card.querySelector('.companion');
   check(pet,'companion present');
   scroll.scrollTop=300;await delay(90);
   let statusBefore=box(card), petBefore=box(pet);
   check(Math.abs(statusBefore[1]-root.querySelector('.topbar').getBoundingClientRect().bottom)<2,'progress pinned under header');
   const row=root.querySelector('.type-todo .row-main');
   row.click();await delay(260);
   check(scroll.scrollTop>=299,'scroll does not jump on completion');
   statusBefore=box(root.querySelector('.progress'));petBefore=box(root.querySelector('.progress .companion'));
   const stage=document.querySelector('.companion-stage'), toast=document.querySelector('.toast');
   check(stage&&toast,'actual habit completion generated reaction and status');
   check(getComputedStyle(stage).pointerEvents==='none','reaction passes taps');
   const stageBefore=box(stage),animBefore=box(stage.firstChild),toastBefore=box(toast),rowBefore=box(root.querySelector('.type-todo .row-main'));
   scroll.scrollTop= Math.min(700,scroll.scrollHeight-innerHeight);await delay(120);
   check(scroll.scrollTop>300,'content moved');
   check(!equal(rowBefore,box(root.querySelector('.type-todo .row-main'))),'habit row moved');
   check(window.scrollY>300&&root.scrollTop===0,'native document scrolls (no nested scroll layer)');
   check(equal(statusBefore,box(root.querySelector('.progress'))),'summary retained viewport position '+statusBefore+' vs '+box(root.querySelector('.progress')));
   check(equal(petBefore,box(root.querySelector('.progress .companion'))),'small pet retained viewport position');
   check(equal(stageBefore,box(stage))&&equal(animBefore,box(stage.firstChild)),'reaction overlay retained viewport position');
   check(equal(toastBefore,box(toast)),'status toast retained viewport position');
   check(document.querySelector('.toast-action'),'undo is still present');
   document.querySelector('.toast-action').click();await delay(80);
   check(root.querySelector('.type-todo .row-main').getAttribute('aria-checked')==='false','Undo succeeds');
   const saved=scroll.scrollTop;root.querySelector('[data-k=settings]').click();await delay(70);
   check(scroll.scrollTop===0,'new route starts at top');
   root.querySelector('[data-k=back]').click();await delay(170);
   check(Math.abs(scroll.scrollTop-saved)<2,'back restores scroll position');
   check(!document.querySelector('.companion-stage')||getComputedStyle(document.querySelector('.companion-stage')).pointerEvents==='none','no interaction blocking');
   // actual keyboard and pointer reorder actions at a nonzero content scroll offset.
   scroll.scrollTop=300;
   let groups=[...root.querySelectorAll('.groups > .group')];
   const ids=groups.map(g=>g.dataset.group);
   groups[1].querySelector('.group-grip').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
   await delay(80);
   check(root.querySelector('.groups > .group').dataset.group===ids[1],'keyboard category reorder works when scrolled');
   groups=[...root.querySelectorAll('.groups > .group')];
   const item=groups[1].querySelector('.item'), grip=item.querySelector('.habit-grip');
   const target=groups[2].querySelector('.item');const id=item.dataset.id, dest=groups[2].dataset.group;
   const fromRect=grip.getBoundingClientRect(),toRect=target.getBoundingClientRect();
   const emit=(type,y)=>grip.dispatchEvent(new PointerEvent(type,{clientY:y,clientX:fromRect.x+3,button:0,pointerId:77,pointerType:'touch',bubbles:true,cancelable:true}));
   emit('pointerdown',fromRect.y+5);emit('pointermove',toRect.y);emit('pointerup',toRect.y);
   await delay(100);
   check(root.querySelector('[data-id="'+id+'"]').closest('.group').dataset.group===dest,'cross-category pointer reorder works when scrolled');
   const sum=root.querySelector('.type-sum .row-main');
   check(!root.querySelector('.type-sum .sum-toggle'),'empty sum has no chevron');
   sum.click();await delay(90);
   check(!root.querySelector('.type-sum .sum-toggle'),'unsaved first entry has no chevron');
   const input=root.querySelector('[data-k=sub-input]'), amount=root.querySelector('.sub-amount-input');
   check(input&&amount,'sum editor opens after scroll');
   input.value='QA Wasser';input.dispatchEvent(new Event('input',{bubbles:true}));amount.value='1';amount.dispatchEvent(new Event('input',{bubbles:true}));
   root.querySelector('.sub-save').click();await delay(150);
   check(root.textContent.includes('QA Wasser'),'named sum entry saved');
   check(root.scrollTop===0,'no nested scroll after sum');
   check(document.querySelector('.companion-stage')&&document.querySelector('.toast'),'sum also generates status and reaction');
   const sumItem=()=>root.querySelector('.type-sum').closest('.item');
   const clickToggle=()=>sumItem().querySelector('.sum-toggle').click();
   const list=()=>document.getElementById(sumItem().querySelector('.sum-toggle').getAttribute('aria-controls'));
   const habitId=sumItem().dataset.id;
   let toggle=sumItem().querySelector('.sum-toggle');
   check(toggle.getAttribute('aria-expanded')==='true'&&list().textContent.includes('QA Wasser'),'default expanded, accessible target');
   const bounds=toggle.getBoundingClientRect(), rowBox=sumItem().querySelector('.habit').getBoundingClientRect();
   check(bounds.width>=43.9&&bounds.height>=43.9&&bounds.right<=rowBox.right,'chevron mobile tap area inside row');
   const beforeData=localStorage.getItem('tagwerk:data:v2'), beforeTotal=sumItem().querySelector('.row-main').textContent;
   // Scroll the actual toggle into the visible section below the pinned summary.
   const scrollToggle=(offset)=>{const r=sumItem().querySelector('.sum-toggle').getBoundingClientRect();window.scrollBy(0,r.top-offset);};
   scrollToggle(Math.round(innerHeight*.62));await delay(100);
   const liveButton=sumItem().querySelector('.sum-toggle');
   const center=()=>{const r=sumItem().querySelector('.sum-toggle').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};};
   const hit=()=>{const p=center();return document.elementFromPoint(p.x,p.y)?.closest('button');};
   const tap=(button, target=button, moved=false)=>{
     const rect=button.getBoundingClientRect(),p={x:rect.x+rect.width/2,y:rect.y+rect.height/2},init={pointerId:99,pointerType:'touch',isPrimary:true,button:0,bubbles:true,cancelable:true,clientX:p.x,clientY:p.y};
     button.dispatchEvent(new PointerEvent('pointerdown',init));
     if(moved)button.dispatchEvent(new PointerEvent('pointermove',{...init,clientY:p.y+50}));
     button.dispatchEvent(new PointerEvent('pointerup',init));
     target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:p.x,clientY:p.y}));
   };
   check(hit()===liveButton,'real hit test at lower scrolled position identifies chevron');
   const next=Array.from(root.querySelectorAll('.habit .row-main')).find(el=>el.getAttribute('role')==='checkbox'&&el.getAttribute('aria-checked')==='false');
   check(next,'neighbor available for touch retarget regression');
   tap(liveButton,next);await delay(60);
   check(next.getAttribute('aria-checked')==='false'&&localStorage.getItem('tagwerk:data:v2')===beforeData,'retargeted touch cannot check another habit');
   tap(liveButton,liveButton,true);await delay(60);
   check(!list().hidden,'scroll gesture never toggles');
   tap(liveButton);await delay(60);
   check(sumItem().querySelector('.sum-toggle')===liveButton&&liveButton.isConnected,'accordion preserves control node');
   check(sumItem().querySelector('.sum-toggle').getAttribute('aria-expanded')==='false'&&list().hidden,'chevron collapses entries only');
   check(sumItem().querySelector('.row-main').textContent===beforeTotal,'sum and progress remain visible');
   check(localStorage.getItem('tagwerk:data:v2')===beforeData,'collapse never changes habit data');
   check(JSON.parse(localStorage.getItem('tagwerk:prefs')).collapsedSums.includes(habitId),'collapse persisted per habit');
   root.querySelector('[data-k=settings]').click();await delay(70);root.querySelector('[data-k=back]').click();await delay(100);
   check(list().hidden,'collapse persists across navigation');
   scrollToggle(Math.round(innerHeight*.75));await delay(100);
   check(hit()===sumItem().querySelector('.sum-toggle'),'hit-test after navigation at lower position');
   tap(hit());await delay(60);
   check(!list().hidden&&list().textContent.includes('QA Wasser'),'expand restores exact entry');
   const nextTap=Array.from(root.querySelectorAll('.habit .row-main')).find(el=>el.getAttribute('role')==='checkbox'&&el.getAttribute('aria-checked')==='false');
   const nextKey=nextTap.dataset.k;tap(nextTap);await delay(60);
   check([...root.querySelectorAll('[data-k]')].find(el=>el.dataset.k===nextKey).getAttribute('aria-checked')==='true','new intentional touch checks own habit');
   document.querySelector('.toast-action').click();await delay(60);
   check([...root.querySelectorAll('[data-k]')].find(el=>el.dataset.k===nextKey).getAttribute('aria-checked')==='false','undo unaffected');
   clickToggle();await delay(40);
   sumItem().querySelector('[data-k^=addsub-]').click();await delay(70);
   check(!list().hidden&&sumItem().querySelector('.sub-amount-input'),'plus expands and opens entry editor');
   const text2=sumItem().querySelector('[data-k=sub-input]'), amount2=sumItem().querySelector('.sub-amount-input');
   text2.value='QA Tee';text2.dispatchEvent(new Event('input',{bubbles:true}));amount2.value='0.5';amount2.dispatchEvent(new Event('input',{bubbles:true}));
   clickToggle();await delay(90);
   check(list().hidden,'collapse during editing commits and folds');
   clickToggle();await delay(70);
   check(list().textContent.includes('QA Tee')&&list().textContent.includes('QA Wasser'),'both named entries retained');
   check(sumItem().querySelectorAll('.sub-text').length===2,'no duplicate sum entry');
   check(!root.querySelector('.type-todo .sum-toggle'),'other habits unchanged');
   const days=[...root.querySelectorAll('.week-day')], selected=days.findIndex(b=>b.classList.contains('selected'));
   const other=days.findIndex(b=>!b.classList.contains('selected')&&!b.disabled);
   check(selected>=0&&other>=0,'week navigation available');
   days[other].click();await delay(65);
   check(!root.querySelector('.type-sum .sum-toggle'),'empty day has no chevron even when another day has entries');
   root.querySelectorAll('.week-day')[selected].click();await delay(65);
   check(root.querySelector('.type-sum .sum-toggle'),'chevron reappears on day with entries');
   sumItem().querySelector('.sub-del').click();await delay(60);
   check(sumItem().querySelector('.sum-toggle')&&sumItem().querySelectorAll('.sub-text').length===1,'chevron remains after deleting one of two');
   sumItem().querySelector('.sub-del').click();await delay(60);
   check(!sumItem().querySelector('.sum-toggle')&&!sumItem().querySelector('.sub-text'),'last deletion removes chevron');
   document.querySelector('.toast-action').click();await delay(65);
   check(sumItem().querySelector('.sum-toggle')&&sumItem().querySelectorAll('.sub-text').length===1,'Undo restores entry and chevron');
   return {width:innerWidth,height:innerHeight,documentScroll:scrollY,scroll:saved,stage:stageBefore,toast:toastBefore,summary:statusBefore,checks:54};
   """,arguments:[:],in:nil,contentWorld:.page)
   print(result as Any)
   exit(0)
  }catch{print(error);exit(1)}}
 }
}
let a=CommandLine.arguments
guard a.count==5, let url=URL(string:a[1]),url.scheme=="http",url.host=="127.0.0.1",
      let width=Double(a[2]),let height=Double(a[3]),width>0,height>0,
      ["dog","cat"].contains(a[4]) else { print("Use a loopback test server, width, height, dog/cat");exit(2) }
let app=NSApplication.shared;app.setActivationPolicy(.prohibited)
let runner=Runner(url,CGFloat(width),CGFloat(height),a[4])
DispatchQueue.main.asyncAfter(deadline:.now()+25){print("timeout");exit(2)};app.run()
