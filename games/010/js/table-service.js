/* Object-slip controls. The dish, bill and blind setting belong to this visit. */
(function () {
  'use strict';
  const {blinds, toast, till} = PocketPlaces;
  const byId = id => document.getElementById(id);
  function buttons(container, names, choose) {
    const group = byId(container);
    return names.map((name,i)=>{
      const button=document.createElement('button');
      button.type='button'; button.textContent=name;
      button.addEventListener('click',()=>choose(i)); group.append(button);
      return button;
    });
  }
  function mark(buttons,selected,locked=false) {
    buttons.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i===selected));
      button.disabled=locked;
    });
  }
  function mountBlinds(room,changed) {
    const stops=buttons('blind-stops',blinds.settings.map(s=>s.name),i=>{
      room.blind=blinds.settings[i];
      show(); changed();
    });
    function show() {
      mark(stops,blinds.settings.indexOf(room.blind));
      byId('blind-swatch').style.height=(8+room.blind.drop*92)+'%';
    }
    show();
  }
  function mountToast(room,changed,onResult) {
    const send=byId('toast-serve');
    let managed=false;
    function choose(field,value) {
      room.plate=toast.choose(room.plate,field,value);
      show(); changed();
    }
    const cuts=buttons('toast-cuts',toast.cuts,i=>choose('cut',toast.cuts[i]));
    const finishes=buttons('toast-finishes',toast.finishes,i=>choose('finish',toast.finishes[i]));
    function show(feedback='') {
      const plate=room.plate, order=toast.orders[plate.order];
      const cutNames=['唔切','切角'], finishNames=['淨牛油','糖漿','煉奶'];
      cuts.forEach((button,i)=>button.textContent=managed ? cutNames[i] : toast.cuts[i]);
      finishes.forEach((button,i)=>button.textContent=managed ? finishNames[i] : toast.finishes[i]);
      byId('cut-label').textContent=managed ? '切法' : 'Cut';
      byId('finish-label').textContent=managed ? '配料' : 'Finish';
      byId('toast-number').textContent=managed ? '西多士工位' : 'Toast order '+(plate.order+1)+' / '+toast.orders.length;
      byId('toast-name').textContent=managed ? '即叫即整西多士' : order.name;
      byId('toast-request').textContent=managed ? cutNames[toast.cuts.indexOf(order.cut)]+' · '+finishNames[toast.finishes.indexOf(order.finish)] : order.cut+' · '+order.finish;
      mark(cuts,toast.cuts.indexOf(plate.cut),plate.served);
      mark(finishes,toast.finishes.indexOf(plate.finish),plate.served);
      byId('toast-feedback').textContent=plate.served ? (managed ? '西多士出咗！可以去下一個未完成工位。' : order.receipt) : feedback;
      send.disabled=managed && plate.served;
      send.textContent=managed ? (plate.served ? '西多士已完成 ✓' : '出碟') :
        plate.served ? (plate.order===toast.orders.length-1 ? 'Start another round' : 'Next toast order') : 'Send plate';
    }
    send.addEventListener('click',()=>{
      const plate=room.plate;
      if (managed && plate.served) return;
      if (plate.served) {
        room.plate=toast.next(plate); show(); cuts[0].focus({preventScroll:true});
      } else {
        room.plate=toast.serve(plate);
        const order=toast.orders[plate.order];
        show(plate.cut!==order.cut ? (managed ? '切法未啱，睇清楚客人要唔切定切角。' : 'Check the cut on the order.') :
          (managed ? '醬料未啱，再睇一次張落單紙。' : 'Check the finish on the order.'));
      }
      changed();
      if (!plate.served) onResult({kind:'toast',success:room.plate.served,plate:room.plate});
    });
    show();
    return {setOrder(index=0,controlled=false) {
      if (!Number.isInteger(index) || index<0 || index>=toast.orders.length) index=0;
      managed=Boolean(controlled); room.plate=toast.fresh(index); show();
    }};
  }
  function mountTill(room,changed,onResult) {
    const undo=byId('bill-undo'), handOver=byId('bill-settle');
    let managed=false;
    const bank=buttons('bill-coins',till.coins.map(c=>'$'+c.value),i=>{
      room.bill=till.add(room.bill,till.coins[i].value);
      show();
      if (bank[i].disabled) handOver.focus({preventScroll:true});
      changed();
    });
    const stock=bank.map(button=>{
      const label=document.createElement('small'); button.append(label); return label;
    });
    function printBill() {
      const {bill:index}=room.bill, bill=till.billFor(room.bill), lines=[];
      byId('bill-number').textContent=managed ? '收銀工位 · 港幣' : 'Bill '+(index+1)+' / '+till.bills.length;
      byId('bill-name').textContent=bill.name;
      bill.items.forEach((qty,i)=>{
        if (!qty) return;
        const item=till.menu[i], line=document.createElement('li'), amount=document.createElement('span');
        line.textContent=qty+' × '+(managed ? item.chinese : item.name); amount.textContent='$'+qty*item.price;
        line.append(amount); lines.push(line);
      });
      byId('bill-lines').replaceChildren(...lines);
      byId('bill-total').textContent='$'+till.subtotal(bill); byId('bill-cash').textContent='$'+bill.cash;
    }
    function show(feedback='') {
      const state=room.bill;
      bank.forEach((button,i)=>{
        const coin=till.coins[i], left=till.left(state,coin);
        stock[i].textContent=left+(managed ? ' 枚' : ' left');
        button.setAttribute('aria-label',managed ? '加入 $'+coin.value+'，仲有 '+left+' 枚' : 'Add $'+coin.value+' coin, '+left+' left');
        button.disabled=state.settled || !left;
      });
      undo.disabled=state.settled || !state.dish.length;
      undo.textContent=managed ? '撤回銀仔' : 'Undo coin';
      byId('bill-counted').textContent='$'+till.counted(state);
      let message=feedback || (managed ? '用已付款減賬單總額，再將找續放入碟。' : 'Count out the change owed.');
      if (state.settled) message=managed ? '找返 $'+till.counted(state)+'，條數啱晒！' : state.dish.length ? '$'+till.counted(state)+' returned. Bill settled.' : 'Exact cash. Bill settled.';
      else if (!feedback && state.dish.length) message=state.dish.map(value=>'$'+value).join(' + ')+(managed ? ' 已放入找續碟。' : ' in the dish.');
      byId('bill-feedback').textContent=message;
      handOver.disabled=managed && state.settled;
      handOver.textContent=managed ? (state.settled ? '找續已完成 ✓' : '交還找續') :
        state.settled ? (state.bill===till.bills.length-1 ? 'Start another shift' : 'Next customer') : 'Hand over change';
    }
    undo.addEventListener('click',()=>{
      room.bill=till.undo(room.bill); show(); changed();
      if (undo.disabled) bank[0].focus({preventScroll:true});
    });
    handOver.addEventListener('click',()=>{
      if (managed && room.bill.settled) return;
      const wasSettled=room.bill.settled;
      if (room.bill.settled) {
        room.bill=till.next(room.bill); printBill(); show(); bank[0].focus({preventScroll:true});
      } else {
        const gap=till.balance(room.bill);
        room.bill=till.settle(room.bill);
        show(gap>0 ? (managed ? '仲差 $'+gap+'，加返啱嘅銀仔。' : 'The dish is $'+gap+' short.') :
          (managed ? '多咗 $'+(-gap)+'，按撤回拎返起。' : 'The dish is $'+(-gap)+' over.'));
      }
      changed();
      if (!wasSettled) onResult({kind:'till',success:room.bill.settled,bill:room.bill});
    });
    printBill(); show();
    return {setOrder(request,controlled=false) {
      managed=Boolean(controlled); room.bill=till.fresh(0,request); printBill(); show();
    }};
  }
  function mount(room,changed,onResult=()=>{}) {
    mountBlinds(room,changed);
    const kitchen=mountToast(room,changed,onResult), cashier=mountTill(room,changed,onResult);
    function setOrders(toastIndex=0,bill,managed=false) {
      kitchen.setOrder(toastIndex,managed); cashier.setOrder(bill,managed); changed();
    }
    return {setOrders,reset() { setOrders(0,undefined,false); },inspect(id) {
        room.atTill=id===till.id;
        byId('blind-panel').hidden=id!==2;
        byId('toast-panel').hidden=id!==toast.id;
        byId('till-panel').hidden=!room.atTill;
      }};
  }
  PocketPlaces.tableService={mount};
})();
