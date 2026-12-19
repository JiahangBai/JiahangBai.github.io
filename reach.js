(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const root = document.documentElement;
  const zh = root.lang.startsWith('zh');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width:720px)');
  const mode = $('.mode');
  const isDark = () => root.dataset.theme === 'dark';
  function themeLabel() {
    const label = isDark() ? (zh ? '浅色模式' : 'Light mode') : (zh ? '深色模式' : 'Dark mode');
    mode.setAttribute('aria-label', label);
    mode.title = label;
    mode.hidden = false;
  }
  themeLabel();
  mode.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('homepage-theme',root.dataset.theme) } catch {}
    themeLabel();
  });

  const nav = $('#nav');
  const menu = $('.navtoggle');
  const more = $('.subtoggle');
  const expanded = b => b.getAttribute('aria-expanded') === 'true';
  function setMenu(b, open) {
    b.setAttribute('aria-expanded', String(open));
    if (b === menu) nav.classList.toggle('open', open);
  }
  function closeMenus() {
    setMenu(more,false);
    setMenu(menu,false);
  }
  for (const b of [menu,more]) b.addEventListener('click', () => setMenu(b,!expanded(b)));
  document.addEventListener('click', e => {
    if (!e.target.closest('.more')) setMenu(more,false);
    if (!e.target.closest('nav,.navtoggle') || e.target.closest('nav a')) closeMenus();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const button = expanded(more) ? more : expanded(menu) ? menu : null;
    if (button) { closeMenus(); button.focus() }
  });
  document.addEventListener('focusin', e => {
    if (!e.target.closest('.bar')) closeMenus();
    if (!e.target.closest('.more')) setMenu(more,false);
  });
  matchMedia('(max-width:900px)').addEventListener('change',closeMenus);
  function anchored() {
    if (location.hash === '#bio') $('#bio').open = true;
  }
  window.addEventListener('hashchange',anchored);
  document.querySelectorAll('a[href="#bio"]').forEach(a=>a.addEventListener('click',()=>{
    $('#bio').open = true;
  }));
  anchored();
  const navItems = $$('#nav a,.nodes a').map(link => [link,$(link.hash)]);
  const sections = navItems.filter(([a])=>a.closest('#nav')).sort(([,a],[,b])=>a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  const papers = navItems.filter(([a])=>a.closest('.nodes'));
  const language = $('.language');
  let ticking = false;
  function updateNav() {
    const limit = $('.bar').offsetHeight + innerHeight * .27;
    const pick = list => list.reduce((current, [a, el]) => {
      if (el.id === 'bio' && !el.open) return current;
      return el.getBoundingClientRect().top <= limit ? a : current;
    }, list[0][0]);
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 2;
    const activeSection = atEnd ? sections.at(-1)[0] : pick(sections);
    const activeArticle = pick(papers);
    for (const [a] of navItems) {
      if (a === activeSection || a === activeArticle) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
    const to = activeSection.hash === '#ongoing' && activeArticle.hash !== '#s2mem' ? activeArticle : activeSection;
    // Preserve an explicitly selected destination while its heading is still in view.
    const explicit = document.getElementById(location.hash.slice(1));
    const top = explicit?.getBoundingClientRect().top;
    const preferred = explicit && top >= 0 && top < innerHeight * .75 ? location.hash : to.hash;
    const dest = preferred === '#about' ? '' : preferred;
    if (language.hash !== dest) language.hash = dest;
    ticking = false;
  }
  function updateNext() {
    if (!ticking) { ticking=true; requestAnimationFrame(updateNav) }
  }
  window.addEventListener('scroll',updateNext,{passive:true});
  window.addEventListener('resize',updateNext);
  window.addEventListener('load',updateNext);
  document.addEventListener('toggle',updateNext,true);
  updateNav();

  // Keep the HTML useful before JavaScript loads, then enable inline disclosure and playback.
  for (const btn of $$('.resources button')) {
    const target = document.getElementById(btn.getAttribute('aria-controls'));
    btn.hidden = false;
    target.hidden = true;
    btn.addEventListener('click', () => {
      target.hidden = !target.hidden;
      btn.setAttribute('aria-expanded',String(!target.hidden));
      updateNext();
    });
  }
  const videos = $$('.demo video');
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) videos.forEach(v => v.pause());
  });
  for (const video of videos) {
    const wrapper = video.parentElement;
    const play = $('button',wrapper);
    const idle = () => {
      video.controls = false;
      wrapper.classList.remove('playing');
      play.hidden = false;
    };
    idle();
    play.addEventListener('click',async () => {
      wrapper.classList.add('playing');
      play.hidden = true;
      video.controls = true;
      video.focus({preventScroll:true});
      try { await video.play() }
      catch {
        if (video.error) {
          const fallback = $('.summary h3 a',wrapper.parentElement).cloneNode(false);
          fallback.textContent = zh ? '打开项目页观看演示 ↗' : 'Watch on the project page ↗';
          fallback.className = 'fallback';
          wrapper.replaceChildren(fallback);
        } else idle();
      }
    });
    video.addEventListener('play',()=>videos.forEach(v=>{if(v!==video) v.pause()}));
    video.addEventListener('ended', () => {video.currentTime=0; idle()});
  }
  if ('IntersectionObserver' in window) {
    const outOfView=new IntersectionObserver(entries=>entries.forEach(e=>{
      if(!e.isIntersecting) e.target.pause();
    }));
    videos.forEach(video => outOfView.observe(video));
  }

  const copy = $('.copy');
  const msg = $('.address [role=status]');
  let resetCopy;
  copy.hidden = false;
  copy.addEventListener('click',async () => {
    const email = $('.address a');
    clearTimeout(resetCopy);
    try {
      await navigator.clipboard.writeText(email.textContent);
      copy.classList.add('done');
      msg.textContent = zh ? '邮箱已复制' : 'Email copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(email);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      msg.textContent = zh ? '已选中邮箱，请复制' : 'Email selected for copying';
    }
    resetCopy=setTimeout(()=>{ msg.textContent=''; copy.classList.remove('done') },2100);
  });

  // Two equal links. Solve both joint angles for a level, translating cup.
  const give = $('.handoff');
  const upper = $('.upper'), lower = $('.lower'), wrist = $('.wrist');
  function position(x,y) {
    const dx=x-202, dy=y-86, a=Math.atan2(dy,dx);
    const b=Math.acos(Math.min(1,Math.hypot(dx,dy)/128));
    const ex=202+64*Math.cos(a+b), ey=86+64*Math.sin(a+b);
    upper.setAttribute('transform','translate(202 86) rotate('+((a+b)*180/Math.PI)+')');
    lower.setAttribute('transform','translate('+ex+' '+ey+') rotate('+((a-b)*180/Math.PI)+')');
    wrist.setAttribute('transform','translate('+x+' '+y+')');
  }
  position(142,49);
  const smooth = t=>t*t*(3-2*t);
  let turn=0;
  function moveArm(elapsed) {
    const out=elapsed<950 ? smooth(elapsed/950) : 1;
    const back=elapsed>2450 ? smooth(Math.min((elapsed-2450)/1050,1)) : 0;
    const p=out-back;
    position(142-55*p,49+9*p-9*Math.sin(p*Math.PI));
    const present = p>.97;
    if (give.classList.contains('show')!==present) {
      give.classList.toggle('show',present);
      $('.reply').textContent=present ? (zh?'请慢用。':'At your service.') : '';
    }
  }
  give.addEventListener('click',()=>{
    if (turn) return;
    const start=performance.now();
    function animate(now) {
      const elapsed = now-start;
      if (reduced.matches) {
        moveArm(1100);
        turn=setTimeout(()=>{moveArm(3500);turn=0},2150);
        return;
      }
      moveArm(elapsed);
      turn=elapsed<3500 ? requestAnimationFrame(animate) : 0;
    }
    turn=requestAnimationFrame(animate);
  });

  // Animate only the headers and small visual accents. Body text is always available.
  if ('IntersectionObserver' in window && !reduced.matches) {
    const entries = new IntersectionObserver(items => {
      for (const item of items) if (item.isIntersecting) {
        item.target.classList.add('arrived');
        entries.unobserve(item.target);
      }
    },{threshold:.05});
    $$('.section-head,.entry,.story,.featured').forEach(el => entries.observe(el));
  }

  const hero=$('.hero'), canvas=$('#particles'), ctx=canvas.getContext('2d');
  const core=$('.core'), ignite=$('.ignite'), rim=$('.rim'), promise=$('.goal a');
  if (!ctx) return;
  const pi=Math.PI, tau=pi*2;
  const {sin,cos,exp,hypot}=Math;
  let w,h,x0,y0,unit,ratio,points=[],columns,rows,angles=[];
  let visible=false, frame=0,prev=0,clock=0,seed=15;
  let mouse=null, leanX=0,leanY=0, signal=-10, warm=false;
  let paper, ink, light, cold, tone;
  const rand=()=>{ seed=seed*16807%2147483647; return seed/2147483647 };
  const tint=(color,alpha)=>'rgba('+color+','+alpha+')';
  const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(x,hi));
  function palette(){
    const dark=isDark();
    paper=dark?'38,68,61':'247,253,248';
    ink=dark?'129,232,199':'9,117,91';
    cold=dark?'97,203,174':'26,153,123';
    light=dark?'200,255,228':'0,117,87';
    tone=dark?1.05:1.2;
  }
  function size(){
    const rect=canvas.getBoundingClientRect();
    const center=core.getBoundingClientRect();
    ratio=Math.min(small.matches?1.5:2,devicePixelRatio||1);
    w=rect.width;h=rect.height;
    if(!w||!h)return;
    unit=center.width;x0=center.left-rect.left+unit/2;y0=center.top-rect.top+unit/2;
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    columns=clamp(Math.round(w/5.5),68,244);
    rows=small.matches?28:43;
    seed=114;
    points=Array.from({length:small.matches?30:92},()=>({
      a:rand()*tau, r:.43+rand()*.69, s:.55+rand()**3*1.9,
      phase:rand()*tau, speed:(.01+.045*rand())*(rand()<.5?1:-1)
    }));
    angles=Array.from({length:small.matches?26:52},()=>({a:rand()*tau,delay:rand()*.25,length:.22+.48*rand()}));
    draw();
  }
  function dot(x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
  }
  function glow(x,y,r,color,opacity){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,tint(color,opacity)); g.addColorStop(.4,tint(color,opacity*.36));g.addColorStop(1,tint(color,0));
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  // Perspective rows form two mountain ridges. Shared samples keep the dots and the contours together.
  function terrain(time,energy,age) {
    const dx=w/columns, mobile=small.matches;
    const base=y0+unit*(mobile?.23:.247);
    const strength=.95+warm*.18;
    const heights=new Float32Array(columns+1);
    const pulseAt=clamp(age/1.9)*1.12+.27;
    const drift=sin(time*.35)*.052+leanX*.046;
    for (let j=0;j<rows;j++){
      const z=j/(rows-1), depth=z*2-1;
      const slope=depth*.17;
      let phase=time*.52-2.35*depth;
      const east=(mobile?.63:.78)+slope+drift;
      const west=-.64+slope*.77+drift;
      const eastRise=.155+.077*cos(phase*.68)+leanY*.05;
      const westRise=.16+.062*sin(phase*.95)-leanY*.05;
      const offset=base+unit*(depth*.175+.052*sin(phase*.71+1.2)+.035*leanY);
      const fade=1-.63*Math.pow(Math.abs(depth),2);
      const shift=.025*sin(phase*.86);
      for(let k=0;k<=columns;k++){
        const x=k*dx,u=(x-x0)/unit;
        const a=(u-east)/.29,b=(u-west)/.235;
        const fold=.049*sin(u*8+phase)+.023*cos(phase*.62+u*14-1.5*depth);
        let y=offset+unit*(fold+shift-eastRise*exp(-a*a)-westRise*exp(-b*b));
        if(mouse) {
          const mx=(x-mouse.x)/105,my=(y-mouse.y)/95;
          y-=24*exp(-mx*mx-my*my);
        }
        if(energy>0) {
          const d=(Math.abs(u)-pulseAt)*6;
          y-=energy*(14+9*depth)*exp(-d*d);
        }
        heights[k]=y;
      }
      if(j%3===0){
        ctx.beginPath();
        for(let k=0;k<=columns;k++) ctx.lineTo(dx*k,heights[k]);
        ctx.strokeStyle=tint(j%6===0?ink:cold,fade*.16*strength);
        ctx.lineWidth=.72;ctx.stroke();
      }
      // Bright sample points move along three of the contour lines.
      if(j===6 || j===12 || j===rows-8){
        const u=(time*.035+j*.162)%1;
        const k=Math.floor(u*columns), fraction=u*columns-k;
        const x=u*w, y=heights[k]*(1-fraction)+heights[k+1]*fraction;
        const opacity=sin(u*pi);
        glow(x,y,13,cold,opacity*.31);
        dot(x,y,2.4,tint(light,opacity));
        dot(x,y,1.2,tint('255,255,255',opacity));
      }
      const crest=Math.pow(Math.max(0,cos(depth*4.1+time*.66)),5);
      const alpha=(.28+.24*crest+.12*z)*fade*tone*strength;
      ctx.fillStyle=tint(j%5===0?cold:ink,alpha);
      const particle=(mobile?.97:1.22)+z*.3+crest*.46+energy*.31;
      for(let k=0;k<=columns;k++){
        ctx.fillRect(k*dx,heights[k],particle,particle);
      }
    }
  }
  function dust(time,energy) {
    const scale=clamp(unit/450,.64,1.1);
    points.forEach(({a,r,s,phase,speed},i)=>{
      const angle=a+speed*time;
      const radius=(r+energy*(.02+.06*sin(phase)))*unit;
      let x=x0+cos(angle)*radius*1.22+leanX*s*5;
      let y=y0+sin(angle)*radius*.96+cos(time*.52+phase)*6+leanY*s*5;
      if(mouse) {
        const dx=x-mouse.x,dy=y-mouse.y,force=clamp(1-hypot(dx,dy)/124)**2;
        x+=dx*force; y+=dy*force;
      }
      if(y<-12||y>h+12||x<0||x>w) return;
      const alpha=.44+.23*sin(phase+time*.79);
      if(s>2.05){
        const l=s*scale*2;
        ctx.strokeStyle=tint(ink,alpha);ctx.lineWidth=.95;
        ctx.beginPath();ctx.moveTo(x-l,y);ctx.lineTo(x+l,y);
        ctx.moveTo(x,y-l);ctx.lineTo(x,y+l);ctx.stroke();
      }else dot(x,y,s*scale,tint(i%3===0?cold:light,alpha));
    });
  }
  function orbit(time,energy) {
    ctx.save();ctx.translate(x0,y0);ctx.scale(unit/480,unit/480);
    // The orbit is drawn behind the photograph and ticks.
    const tilt=-.42+leanY*.1+.035*sin(time*.36);
    ctx.rotate(tilt);
    for (let k=0;k<2;k++) {
      const a=266+18*k, b=74+13*k;
      ctx.strokeStyle=tint(k?cold:ink,k?.23:.37);
      ctx.lineWidth=k?.78:1;
      ctx.beginPath();ctx.ellipse(0,0,a,b,0,0,tau);ctx.stroke();
      const phase=time*(k?-.24:.39)+(k?2.75:.25)+energy*.34;
      for(const offset of [0,pi]){
        const q=phase+offset;
        const x=cos(q)*a,y=sin(q)*b;
        if(hypot(x,y)<158)continue;
        for(let n=0;n<13;n++){
          const t=q-(k?-1:1)*n*.014;
          dot(cos(t)*a,sin(t)*b,1.6-.1*n,tint(light,.66-.047*n));
        }
        glow(x,y,15,cold,.42);
        dot(x,y,3.7,tint(light,.95));dot(x,y,1.6,'#efffff');
      }
    }
    ctx.restore();
    // A translucent veil clears a well around the instrument.
    const veil=ctx.createRadialGradient(x0,y0,unit*.22,x0,y0,unit*.455);
    veil.addColorStop(0,tint(paper,.99)); veil.addColorStop(.53,tint(paper,.94));veil.addColorStop(1,tint(paper,0));
    ctx.fillStyle=veil;ctx.fillRect(x0-unit*.46,y0-unit*.46,unit*.92,unit*.92);
    const r=unit*.322;
    const a=time*.45-.82+energy*.36;
    for(let k=0;k<3;k++){
      const q=a+k*tau/3;
      const x=x0+cos(q)*r,y=y0+sin(q)*r;
      glow(x,y,unit*.074,cold,.36+energy*.2);
      ctx.strokeStyle=tint(light,.73);ctx.lineWidth=1.9;
      ctx.beginPath();ctx.arc(x0,y0,r,q-.32,q);ctx.stroke();
      dot(x,y,2.25,tint(light,.95));
    }
  }
  function wave(age) {
    if(age<0||age>2.15) return;
    angles.forEach(({a,delay,length})=>{
      const t=clamp((age-delay)/1.8);
      if(!t||t>=1)return;
      const r=unit*(.3+length*(1-(1-t)**3));
      dot(x0+cos(a+t*.12)*r,y0+sin(a+t*.12)*r,1.2*(1-t)+.58,tint(light,(1-t)*.86));
    });
    for(const delay of [0,.17]){
      const p=clamp((age-delay)/1.72);
      if(!p||p>=1)continue;
      const r=unit*(.30+.43*(1-(1-p)**2));
      ctx.lineWidth=1.1;ctx.strokeStyle=tint(ink,(1-p)**2*.66);
      ctx.beginPath();ctx.arc(x0,y0,r,0,tau);ctx.stroke();
    }
  }
  function draw(){
    if(!w||!h||!unit)return;
    const age=clock-signal;
    const energy=age>0&&age<1.85 ? sin(pi*age/1.85)**2 : 0;
    const t=clock;
    ctx.clearRect(0,0,w,h);
    terrain(t,energy,age);
    dust(t,energy);
    orbit(t,energy);
    wave(age);
    if(!reduced.matches) {
      const spin=4.4*sin(t*.42)+leanX*7+energy*22+(warm?7:0);
      rim.style.transform='rotate('+spin+'deg)';
    } else rim.style.removeProperty('transform');
  }
  function step(now){
    const diff=now-prev;
    if (diff>=(small.matches?48:32)){
      clock+=Math.min(diff,80)*.001;prev=now;
      const x=mouse?clamp((mouse.x-x0)/unit,-1,1):0;
      const y=mouse?clamp((mouse.y-y0)/unit,-.8,.8):0;
      leanX+=(x-leanX)*.15;leanY+=(y-leanY)*.15;
      draw();
      if(clock-signal>1.5) core.classList.remove('charged');
    }
    frame=requestAnimationFrame(step);
  }
  function sync(){
    cancelAnimationFrame(frame);frame=0;
    const on=visible&&!document.hidden&&!reduced.matches;
    hero.classList.toggle('active',on);
    ignite.hidden=reduced.matches;
    if(on){prev=performance.now();frame=requestAnimationFrame(step)}
    else {
      mouse=null;leanX=leanY=0;
      signal=-10;core.classList.remove('charged');
      if(visible)draw();
    }
  }
  function fire(){
    if(reduced.matches)return;
    signal=clock;
    core.classList.add('charged');
  }
  function near(){
    warm=true;
    if(clock-signal>2.2)fire();
  }
  for(const el of [core,promise]) {
    el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')near()});
    el.addEventListener('pointerleave',()=>{warm=false});
  }
  ignite.addEventListener('click',fire);
  hero.addEventListener('pointermove',e=>{
    if(small.matches||reduced.matches||e.pointerType!=='mouse')return;
    const r=canvas.getBoundingClientRect();
    mouse={x:e.clientX-r.left,y:e.clientY-r.top};
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{mouse=null});
  document.addEventListener('visibilitychange',sync);
  mode.addEventListener('click',()=>{palette();draw();fire()});
  reduced.addEventListener('change',sync);
  palette();size();hero.classList.add('alive');
  if ('ResizeObserver' in window) {
    const resize=new ResizeObserver(size);
    for(const el of [canvas,core,hero]) resize.observe(el);
  } else window.addEventListener('resize',size);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(hero);
  } else {visible=true;sync()}
})();
