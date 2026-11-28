(function () {
  'use strict';
  const {tea} = PocketPlaces;
  function mount(onOpen,onChange,onResult=()=>{}) {
    const byId = id => document.getElementById(id);
    const toggle=byId('brew-toggle'), panel=byId('brew-bench'), serve=byId('brew-serve');
    const black=byId('pour-tea'), milk=byId('pour-milk'), undo=byId('brew-undo');
    const doses=byId('brew-measures'), status=byId('brew-status');
    let order=null, managed=false;
    function render(message) {
      const recipe=tea.recipes[order.recipe], size=order.pours.length, counts=tea.count(order);
      byId('brew-name').textContent=managed ? ['招牌奶茶','茶奶各半','奶香奶茶'][order.recipe] : recipe.name;
      byId('brew-target').textContent=managed ? recipe.tea+' 份茶 + '+recipe.milk+' 份奶' : recipe.tea+' tea + '+recipe.milk+' milk';
      byId('brew-count').textContent=size+' / '+tea.capacity;
      black.textContent=managed ? '+ 茶' : '+ Tea';
      milk.textContent=managed ? '+ 奶' : '+ Milk';
      undo.textContent=managed ? '撤回' : 'Undo';
      doses.replaceChildren(...Array.from({length:tea.capacity},(_,i)=>{
        const mark=document.createElement('span');
        mark.className=order.pours[i] || 'empty';
        mark.textContent=managed && order.pours[i] ? (order.pours[i]==='tea' ? '茶' : '奶') : order.pours[i] || '·';
        return mark;
      }));
      status.textContent=message || (managed ? (order.served ? '奶茶已交齊！可以去下一個未完成工位。' :
        !size ? '照落單配方加滿四格；落錯可以撤回。' : '杯入面有 '+counts.tea+' 份茶、'+counts.milk+' 份奶。') :
        (order.served ? recipe.receipt : !size ? 'Start with an empty cup.' : counts.tea+' tea and '+counts.milk+' milk in the cup.'));
      black.disabled=milk.disabled=order.served || size===tea.capacity;
      undo.disabled=order.served || !size;
      serve.disabled=size<tea.capacity || (managed && order.served);
      serve.textContent=managed ? (order.served ? '奶茶已完成 ✓' : '交杯') :
        !order.served ? 'Serve cup' : order.recipe===tea.recipes.length-1 ? 'Brew again' : 'Next recipe';
    }
    function close() {
      panel.hidden=true;
      toggle.setAttribute('aria-expanded','false');
    }
    function open() {
      panel.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      if (!order) order=tea.fresh();
      render();
      onOpen();
      onChange(order,false);
    }
    toggle.addEventListener('click',()=>{
      if (!panel.hidden) close(); else open();
    });
    function edit(next,stir) {
      if (order===next) return;
      order=next;
      render();
      onChange(order,stir);
      if (order.pours.length===tea.capacity) serve.focus({preventScroll:true});
      else if (!order.pours.length) black.focus({preventScroll:true});
    }
    black.addEventListener('click',()=>{ if (order) edit(tea.pour(order,'tea'),true); });
    milk.addEventListener('click',()=>{ if (order) edit(tea.pour(order,'milk'),true); });
    undo.addEventListener('click',()=>{ if (order) edit(tea.undo(order),false); });
    serve.addEventListener('click',()=>{
      if (!order || (managed && order.served)) return;
      if (order.served) {
        edit(tea.next(order),false);
      } else {
        const served=tea.serve(order);
        if (served===order) {
          render(managed ? '茶奶比例未啱。按撤回，換返啱嘅份量再交杯。' : 'That ratio misses the order. Undo the last measure to adjust it.');
          undo.focus({preventScroll:true});
        } else {
          order=served;
          render();
          onChange(order,false);
        }
        onResult({kind:'tea',success:served.served,order});
      }
    });
    function setOrder(recipe=0, controlled=false) {
      if (!Number.isInteger(recipe) || recipe<0 || recipe>=tea.recipes.length) recipe=0;
      managed=Boolean(controlled); order=tea.fresh(recipe);
      render(); onChange(order,false);
    }
    return {close,open,setOrder,reset() { setOrder(0,false); close(); }};
  }
  PocketPlaces.teaBench={mount};
})();
