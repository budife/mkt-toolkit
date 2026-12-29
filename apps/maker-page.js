/* The Maker page: fill profile + changelog. */
(function(){
      var data=window.MKT_MAKER_DATA;
      if(!data)return;
      document.getElementById('maker-name').textContent=data.name;
      document.getElementById('maker-role').textContent=data.role;
      document.getElementById('maker-bio').textContent=data.bio;
      document.getElementById('maker-github').href=data.github;
      document.getElementById('maker-instagram').href=data.instagram;
      document.getElementById('maker-linkedin').href=data.linkedin;
      var changeList=document.getElementById('maker-change-list');
      var moreButton=document.getElementById('maker-more-changes');
      var searchInput=document.getElementById('change-search');
      var visibleChanges=10;
      var filtered=data.changes;
      function applyFilter(){
        var q=(searchInput.value||'').toLowerCase();
        filtered=q?data.changes.filter(function(c){
          var text=c.description||(c.items||[]).join(' ');
          return (c.title+' '+text).toLowerCase().indexOf(q)>=0;
        }):data.changes;
        visibleChanges=10;
        renderChanges();
      }
      function renderChanges(){
        changeList.innerHTML=filtered.slice(0,visibleChanges).map(function(change){
          var desc=change.description||(change.items||[]).join(' ');
          return '<li class="maker-change"><div class="maker-change-meta"><span class="maker-change-version">'+change.version+'</span><span class="maker-change-date">'+change.date+'</span></div><h3>'+change.title+'</h3><p>'+desc+'</p></li>';
        }).join('');
        var remaining=filtered.length-visibleChanges;
        moreButton.hidden=remaining<=0;
        if(remaining>0)moreButton.textContent='View '+Math.min(10,remaining)+' more changes';
      }
      moreButton.addEventListener('click',function(){visibleChanges+=10;renderChanges();});
      searchInput.addEventListener('input',applyFilter);
      renderChanges();
    }());
