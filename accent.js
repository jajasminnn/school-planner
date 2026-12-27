/* Planner (app.html) only: use this device's last chosen accent color (saved by the planner in Settings) before the
   page paints, so the loading screen matches. The landing and login pages don't load this: they are always JASync teal. */
(function(){
  try{
    var hex=localStorage.getItem('school-planner-accent');
    if(!/^#[0-9a-fA-F]{6}$/.test(hex||''))return;
    var n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255,root=document.documentElement;
    root.style.setProperty('--accent',hex);
    // Light (pastel) accents get dark text, like isLightColor in app.js
    var l=function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)},light=.2126*l(r)+.7152*l(g)+.0722*l(b)>.4;
    root.classList.toggle('accent-pastel',light);
    root.style.setProperty('--accent-soft','rgba('+r+','+g+','+b+','+(light?'.36':'.14')+')');
    var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',hex);
  }catch(e){}
})();
