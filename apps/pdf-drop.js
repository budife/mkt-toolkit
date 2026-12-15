/* PDF Merge: drop-zone wiring (extracted from the page). */
(function(){
  var input=document.getElementById("pdf-input");
  var zone=document.querySelector(".pdf-drop");
  if(!input||!zone)return;
  function handle(files){ try{input.files=files;}catch(e){} input.dispatchEvent(new Event("change")); }
  ["dragenter","dragover"].forEach(function(ev){zone.addEventListener(ev,function(e){e.preventDefault();zone.classList.add("dragging");});});
  ["dragleave","drop"].forEach(function(ev){zone.addEventListener(ev,function(e){e.preventDefault();zone.classList.remove("dragging");});});
  zone.addEventListener("drop",function(e){e.preventDefault();zone.classList.remove("dragging");if(e.dataTransfer&&e.dataTransfer.files.length)handle(e.dataTransfer.files);});
})();
