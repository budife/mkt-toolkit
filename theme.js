(function(){
  var key='mkt-theme';
  function apply(t){document.documentElement.setAttribute('data-theme',t);}
  var saved=null; try{saved=localStorage.getItem(key);}catch(e){}
  if(saved) apply(saved);
  else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches) apply('dark');
  window.addEventListener('DOMContentLoaded',function(){
    var btn=document.createElement('button');
    btn.type='button';
    btn.setAttribute('aria-label','Toggle dark mode');
    btn.style.cssText=[
      'position:fixed',
      'bottom:82px',
      'right:20px',
      'z-index:9999',
      'width:36px',
      'height:36px',
      'border-radius:8px',
      'border:1px solid var(--line,#e5e1d9)',
      'background:var(--surface,#fff)',
      'color:var(--ink,#2d2b28)',
      'fill:currentColor',
      'font-size:16px',
      'cursor:pointer',
      'box-shadow:var(--shadow,0 4px 12px rgba(45,43,40,.08))',
      'display:grid',
      'place-items:center',
      'transition:background .15s,border-color .15s'
    ].join(';');
    var SVG_SUN='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41-1.41"/></svg>';
    var SVG_MOON='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    function sync(){btn.innerHTML=document.documentElement.getAttribute('data-theme')==='dark'?SVG_SUN:SVG_MOON;}
    sync();
    btn.addEventListener('click',function(){
      var cur=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
      try{localStorage.setItem(key,cur);}catch(e){}
      apply(cur); sync();
    });
    document.body.appendChild(btn);
  });
})();
