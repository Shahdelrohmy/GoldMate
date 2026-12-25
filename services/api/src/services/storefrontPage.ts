// The public page of one shop (/s/<shop id>). One static HTML file: it reads /public/shops/<id> and builds the page with
// textContent, so a shop name or product name can never run as code. Arabic by default, ?lang=en for English.
export const STOREFRONT_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GoldMate</title>
<style>
:root{--bg:#111;--card:#1b1b1b;--raised:#242424;--gold:#d4af37;--text:#f4efe3;--muted:#a79f8a;--border:#2e2e2e;--ok:#4caf7d;--bad:#e5655b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
main{max-width:960px;margin:0 auto;padding:20px 16px 60px}
header.hero{background:linear-gradient(135deg,#2a2210,#1b1b1b);border:1px solid var(--gold);border-radius:16px;padding:20px;margin-bottom:20px}
h1{margin:0 0 4px;color:var(--gold);font-size:26px}h2{margin:24px 0 12px;font-size:20px}
.muted{color:var(--muted);font-size:14px}.offer{margin-top:12px;background:#10261b;border:1px solid var(--ok);border-radius:10px;padding:10px 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
.ph{height:150px;background:var(--raised);display:flex;align-items:center;justify-content:center;color:var(--gold);font-size:40px}
.ph img{width:100%;height:100%;object-fit:cover}
.body{padding:12px;display:flex;flex-direction:column;gap:4px;flex:1}.price{color:var(--gold);font-weight:700}
button{font:inherit;cursor:pointer;border-radius:10px;border:0;padding:10px 14px;background:var(--gold);color:#111;font-weight:700}
button.secondary{background:transparent;color:var(--text);border:1px solid var(--border)}button:disabled{opacity:.5;cursor:default}
.card button{margin-top:auto}
dialog{background:var(--card);color:var(--text);border:1px solid var(--gold);border-radius:16px;padding:20px;max-width:420px;width:92%}
dialog::backdrop{background:rgba(0,0,0,.7)}
label{display:block;margin:12px 0 4px;font-size:14px;color:var(--muted)}
input{width:100%;font:inherit;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--raised);color:var(--text)}
.row{display:flex;gap:10px;margin-top:16px}.row>*{flex:1}.err{color:var(--bad);margin-top:10px;min-height:1.4em}
.ok{color:var(--ok);font-size:18px;font-weight:700}.note{font-size:13px;color:var(--muted);margin-top:10px}
</style>
</head>
<body>
<main>
<header class="hero"><h1 id="name">…</h1><div class="muted" id="info"></div><div class="muted" id="rating"></div><div class="offer" id="offer" hidden></div></header>
<h2 id="productsTitle"></h2>
<div id="msg" class="muted"></div>
<div class="grid" id="grid"></div>
<p class="note" id="disclaimer"></p>
</main>
<dialog id="dlg"><form method="dialog" id="form">
<h3 id="dTitle" style="margin:0;color:var(--gold)"></h3><div class="muted" id="dProduct"></div><div class="price" id="dPrice"></div>
<label for="fName" id="lName"></label><input id="fName" maxlength="80" autocomplete="name" required>
<label for="fPhone" id="lPhone"></label><input id="fPhone" maxlength="20" inputmode="tel" autocomplete="tel" required>
<div class="note" id="dNote"></div><div class="err" id="dErr" role="alert"></div>
<div class="row"><button type="submit" id="pay"></button><button type="button" class="secondary" id="cancel"></button></div>
<div class="row"><button type="button" class="secondary" id="declined"></button></div>
</form></dialog>
<script>
(function(){
var en=new URLSearchParams(location.search).get('lang')==='en';
var T=en?{dir:'ltr',lang:'en',products:'Products',none:'This shop has no products yet.',load:'Loading…',fail:'Could not load the shop. Try again later.',
buy:'Order',noPrice:'Price not available',karat:'K',g:'g',egp:'EGP',offer:'Offer: ',rating:'Rating ',reviews:' reviews',
title:'Order for pickup',name:'Your name',phone:'Phone number',pay:'Pay (test)',cancel:'Cancel',declined:'Test a declined card',
note:'Sandbox payment: no real money is charged. You pick the piece up from the shop.',
done:'Order paid. Show your name and phone at the shop to pick it up.',declinedMsg:'The test card was declined.',many:'Too many tries. Wait a few minutes.',gone:'This shop or product is no longer available.',
generic:'Something went wrong. Try again.',disc:'Prices are estimates and change with the gold price. Pickup from the shop only.',phoneBad:'Enter a valid phone number.',total:'Price'}
:{dir:'rtl',lang:'ar',products:'المنتجات',none:'المحل لسه مضافش منتجات.',load:'جاري التحميل…',fail:'مقدرناش نحمّل المحل. جرّب بعد شوية.',
buy:'اطلب',noPrice:'السعر مش متاح',karat:'عيار ',g:'جم',egp:'جنيه',offer:'عرض: ',rating:'التقييم ',reviews:' تقييم',
title:'اطلب للاستلام من المحل',name:'اسمك',phone:'رقم التليفون',pay:'ادفع (تجريبي)',cancel:'إلغاء',declined:'جرّب كارت مرفوض',
note:'دفع تجريبي (Sandbox): مفيش فلوس بتتخصم. بتستلم القطعة من المحل.',
done:'تم الدفع. وريّ المحل اسمك ورقمك علشان تستلم.',declinedMsg:'الكارت التجريبي اترفض.',many:'محاولات كتير. استنى كام دقيقة.',gone:'المحل أو المنتج مبقاش متاح.',
generic:'حصلت مشكلة. جرّب تاني.',disc:'الأسعار تقديرية وبتتغير مع سعر الدهب. الاستلام من المحل فقط.',phoneBad:'اكتب رقم تليفون صحيح.',total:'السعر'};
document.documentElement.lang=T.lang;document.documentElement.dir=T.dir;
var $=function(id){return document.getElementById(id)};
var id=location.pathname.split('/').filter(Boolean).pop();
var money=function(p){return (p/100).toLocaleString(en?'en-EG':'ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+T.egp};
var kind={coin:en?'Coin':'جنيه/عملة',bar:en?'Bar':'سبيكة',jewelry:en?'Jewelry':'مشغولات'};
$('productsTitle').textContent=T.products;$('msg').textContent=T.load;$('disclaimer').textContent=T.disc;
$('dTitle').textContent=T.title;$('lName').textContent=T.name;$('lPhone').textContent=T.phone;$('pay').textContent=T.pay;$('cancel').textContent=T.cancel;$('declined').textContent=T.declined;$('dNote').textContent=T.note;
var chosen=null;
function errText(status,code){if(status===429)return T.many;if(status===404||status===410)return T.gone;if(code==='payment_declined')return T.declinedMsg;if(status===400)return T.phoneBad;return T.generic}
function card(p){
 var c=document.createElement('div');c.className='card';
 var ph=document.createElement('div');ph.className='ph';
 if(p.image_url&&/^https:/.test(p.image_url)){var im=document.createElement('img');im.alt=p.name;im.src=p.image_url;ph.appendChild(im)}else{ph.textContent='◆'}
 var b=document.createElement('div');b.className='body';
 var n=document.createElement('strong');n.textContent=p.name;
 var d=document.createElement('div');d.className='muted';d.textContent=kind[p.piece_type]+' · '+T.karat+p.karat+' · '+p.weight_g+' '+T.g;
 var pr=document.createElement('div');pr.className='price';pr.textContent=p.price_piasters===null?T.noPrice:money(p.price_piasters);
 var bt=document.createElement('button');bt.textContent=T.buy;bt.disabled=p.price_piasters===null;
 bt.addEventListener('click',function(){chosen=p;$('dProduct').textContent=p.name;$('dPrice').textContent=T.total+': '+money(p.price_piasters);$('dErr').textContent='';$('pay').disabled=false;$('dlg').showModal()});
 b.appendChild(n);b.appendChild(d);b.appendChild(pr);b.appendChild(bt);c.appendChild(ph);c.appendChild(b);return c}
fetch('/public/shops/'+encodeURIComponent(id)).then(function(r){if(!r.ok)throw r;return r.json()}).then(function(data){
 var s=data.shop;document.title=s.name+' · GoldMate';$('name').textContent=s.name;$('info').textContent=s.address+' · '+s.phone;
 if(s.rating!==null&&s.rating!==undefined)$('rating').textContent=T.rating+Number(s.rating).toFixed(1)+' ('+s.reviews_count+T.reviews+')';
 if(s.active_offer){$('offer').hidden=false;$('offer').textContent=T.offer+s.active_offer.title}
 var g=$('grid');$('msg').textContent=data.products.length?'':T.none;
 data.products.forEach(function(p){g.appendChild(card(p))})
}).catch(function(){$('msg').textContent=T.fail});
function order(simulate){
 if(!chosen)return;$('pay').disabled=true;$('dErr').textContent='';
 fetch('/public/shops/'+encodeURIComponent(id)+'/orders',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({product_id:chosen.id,name:$('fName').value,phone:$('fPhone').value,simulate:simulate})})
 .then(function(r){return r.json().then(function(b){return {r:r,b:b}})})
 .then(function(x){
  if(x.r.ok){$('dlg').close();$('msg').className='ok';$('msg').textContent=T.done;window.scrollTo(0,0);return}
  $('dErr').textContent=errText(x.r.status,x.b&&x.b.error&&x.b.error.code);$('pay').disabled=false})
 .catch(function(){$('dErr').textContent=T.generic;$('pay').disabled=false})}
$('form').addEventListener('submit',function(e){e.preventDefault();order('success')});
$('declined').addEventListener('click',function(){order('declined')});
$('cancel').addEventListener('click',function(){$('dlg').close()});
})();
</script>
</body>
</html>`
