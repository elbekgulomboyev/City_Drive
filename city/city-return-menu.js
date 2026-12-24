/* Return to the main menu without discarding the persistent economy. */
(function(root){
  'use strict';
  const doc=root.document;if(!doc)return;
  const el=id=>doc.getElementById(id);
  const home=el('gameMenuHome'),pane=el('gameMenuExitDialog');
  const cancel=el('gameMenuCancel'),confirm=el('gameMenuConfirm');
  if(!home||!pane||!cancel||!confirm)return;
  let open=false,leaving=false;
  function eligible(){
    const b=doc.body;
    return b.classList.contains('play') &&
      !['mapbig','defeated','city-mission-open'].some(c=>b.classList.contains(c)) &&
      !root.cityEconomyPaused&&!root.cityLoading&&!root.cityDefeated &&
      !root.cityBoardingBusy&&!root.cityTaxiBoarding &&
      !doc.documentElement.hasAttribute('data-cd-update-gate');
  }
  function show(){
    if(open||leaving||!eligible())return false;
    open=true;
    root.cityEconomyPaused=true;
    doc.body.classList.add('city-return-open');
    root.cityMissionPause?.();
    pane.hidden=false;
    cancel.focus?.();
    return true;
  }
  function close(){
    if(!open||leaving)return;
    open=false;
    pane.hidden=true;
    doc.body.classList.remove('city-return-open');
    root.cityEconomyPaused=false;
    root.cityMissionResume?.();
    if(doc.body.classList.contains('m'))home.focus?.();
  }
  function leave(){
    if(!open||leaving)return;
    leaving=true;
    confirm.disabled=cancel.disabled=true;
    // The same save/reload lifecycle is already used by the in-game shop.
    root.CityEconomy?.save?.();
    try{root.sessionStorage?.removeItem('city-open-shop');}catch(_){}
    root.cityResetTouch?.();
    root.location.reload();
  }
  home.addEventListener('click',show);
  cancel.addEventListener('click',close);
  confirm.addEventListener('click',leave);
  pane.addEventListener('click',e=>{if(e.target===pane)close();});
  doc.addEventListener('keydown',e=>{
    if(open){
      if(e.code==='Escape'){e.preventDefault();close();}
      else if(e.code==='Tab'){
        e.preventDefault();
        (doc.activeElement===cancel?confirm:cancel).focus?.();
      } else if(!['Space','Enter'].includes(e.code)||![cancel,confirm].includes(doc.activeElement)){
        e.preventDefault();
      }
      e.stopImmediatePropagation();
      return;
    }
    if(e.code==='KeyH'&&!e.repeat&&eligible()){
      e.preventDefault();e.stopImmediatePropagation();show();
    }
  },true);
})(window);
