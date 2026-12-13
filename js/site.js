/* Müşteri randevu sayfası — salon adı, kategori seçimi, randevu formu, sorgu/iptal */
(function(){
'use strict';
var CFG=window.RV;
var sb=supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_KEY);
var SLUG=(new URLSearchParams(location.search).get('salon'))||CFG.SALON;
var S={sa:null,firm:null,kat:[],paket:[],galeri:[],malz:[],sel:[],formKod:null};

function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function TL(n){return n==null||n===''?'':new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(n))+' ₺'}
function bugun(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'})}
function tarihUzun(t){return t?new Date(t+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long'}):''}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove('on')},2600)}
function fmtIban(s){return String(s||'').replace(/\s+/g,'').toUpperCase().replace(/(.{4})/g,'$1 ').trim()}
async function q(p){var r=await p;if(r&&r.error)throw r.error;return r.data}
function kopyala(metin){
  try{if(navigator.clipboard&&navigator.clipboard.writeText){return navigator.clipboard.writeText(metin).then(function(){toast('Kopyalandı')},function(){toast('Kopyalanamadı, elle seçin')})}}catch(e){}
  toast('Kopyalanamadı, elle seçin');
}
function sakla(k,v){try{localStorage.setItem(k,v)}catch(e){}}

/* ---------- uzun yazıları temizle / özetle ---------- */
function bolInline(h){
  return /(?:^|\s)1[.)]\s[\s\S]*\s2[.)]\s/.test(h)?h.replace(/\s+(?=\d{1,2}[.)]\s)/g,'\n'):h;
}
function duzMetin(s){
  var l=String(s==null?'':s).replace(/\r/g,'').split('\n').map(bolInline).join('\n').split('\n').map(function(h){
    return h.replace(/\*\*(.+?)\*\*/g,'$1').replace(/__(.+?)__/g,'$1').replace(/^\s*#{1,6}\s*/,'').replace(/^\s*(?:\d+[.)]|[-*\u2022])\s+/,'').replace(/[*_`]+/g,'').replace(/\s+/g,' ').trim();
  }).filter(Boolean);
  if(!l.length)return '';
  var o=l[0];
  for(var i=1;i<l.length;i++)o+=(/[.!?\u2026:;]$/.test(o)?' ':'. ')+l[i];
  return o;
}
function ozetMetin(s,n){
  var t=duzMetin(s);n=n||110;
  if(t.length<=n)return t;
  var k=t.slice(0,n),i=k.lastIndexOf(' ');
  return (i>40?k.slice(0,i):k).replace(/[\s,.;:\-]+$/,'')+'…';
}
function zenginMetin(s){
  var satir=String(s==null?'':s).replace(/\r/g,'').split('\n').map(bolInline).join('\n').split('\n'),out=[],liste=null;
  function kapat(){if(liste){out.push('</'+liste+'>');liste=null}}
  function bicim(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/__(.+?)__/g,'<b>$1</b>').replace(/[*`]+/g,'')}
  satir.forEach(function(h){
    var t=h.trim(),m;
    if(!t){kapat();return}
    if((m=/^(\d+)[.)]\s+(.*)$/.exec(t))){if(liste!=='ol'){kapat();out.push('<ol>');liste='ol'}out.push('<li>'+bicim(m[2])+'</li>');return}
    if((m=/^[-*\u2022]\s+(.*)$/.exec(t))){if(liste!=='ul'){kapat();out.push('<ul>');liste='ul'}out.push('<li>'+bicim(m[1])+'</li>');return}
    kapat();
    if((m=/^#{1,6}\s*(.*)$/.exec(t)))out.push('<p class="dBas">'+bicim(m[1])+'</p>');
    else out.push('<p>'+bicim(t)+'</p>');
  });
  kapat();
  return out.join('');
}
function uzunMu(s){var t=String(s||'');return t.length>130||/\n/.test(t.trim())||/\*\*/.test(t)}

/* ---------- kaydırmalı galeri (oklar + otomatik kayma) ---------- */
function sliderBagla(id,otomatik){
  var s=document.getElementById(id);if(!s)return;
  var kok=s.closest('.sliderBlok')||document;
  var adim=function(){var c=s.firstElementChild;return c?c.getBoundingClientRect().width+14:s.clientWidth*0.8};
  function git(y){
    var son=s.scrollLeft+s.clientWidth>=s.scrollWidth-6;
    if(y>0&&son)s.scrollTo({left:0,behavior:'smooth'});
    else if(y<0&&s.scrollLeft<6)s.scrollTo({left:s.scrollWidth,behavior:'smooth'});
    else s.scrollBy({left:y*adim(),behavior:'smooth'});
  }
  $$('.ok[data-sl="'+id+'"]',kok).forEach(function(b){b.onclick=function(){bekle();git(+b.dataset.yon)}});
  var dur=false,zm=null;
  function bekle(){dur=true;clearTimeout(zm);zm=setTimeout(function(){dur=false},9000)}
  ['pointerdown','touchstart','wheel','focusin'].forEach(function(o){s.addEventListener(o,bekle,{passive:true})});
  s.addEventListener('mouseenter',function(){dur=true});
  s.addEventListener('mouseleave',function(){dur=false});
  if(otomatik){
    var t=setInterval(function(){
      if(!document.body.contains(s)){clearInterval(t);return}
      if(dur||document.hidden)return;
      git(1);
    },4500);
  }
}
function sliderHtml(id,baslik,alt,kartlar,sinif){
  return '<section class="sliderBlok '+(sinif||'')+'"><div class="malzBas"><div><h2 class="baslik2 sbas">'+baslik+'</h2>'+(alt?'<p class="acik">'+alt+'</p>':'')+'</div></div>'+
    '<div class="slWrap"><button type="button" class="ok slOk sol" data-sl="'+id+'" data-yon="-1" aria-label="Önceki">‹</button>'+
    '<div class="seritler slid" id="'+id+'">'+kartlar+'</div>'+
    '<button type="button" class="ok slOk sag" data-sl="'+id+'" data-yon="1" aria-label="Sonraki">›</button></div></section>';
}
function galHtml(){
  if(!S.galeri.length)return '';
  return sliderHtml('gSerit','Makyaj çalışmalarımız','',S.galeri.map(function(g,i){
    return '<button type="button" class="gf" data-g="'+i+'">'+(g.tur==='video'?'<video src="'+esc(g.url)+'#t=0.1" preload="metadata" muted playsinline></video><span class="oyna">▶</span>':'<img src="'+esc(g.url)+'" alt="" loading="lazy">')+'</button>';
  }).join(''),'galBlok');
}
function galBagla(){
  sliderBagla('gSerit',true);
  $$('.gf').forEach(function(b){b.onclick=function(){var g=S.galeri[+b.dataset.g];buyukAc(g.url,g.tur==='video')}});
}
function oku(k){try{return localStorage.getItem(k)}catch(e){return null}}

var IKON={
  gelinlik:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3l3 3 3-3"/><path d="M9 3l-1 6-4 12h16L16 9l-1-6"/><path d="M8 9h8"/></svg>',
  salon:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l1.5-5h15L21 10"/><path d="M4 10v10h16V10"/><path d="M9 20v-6h6v6"/><path d="M3 10c0 1.5 1.2 2.5 2.5 2.5S8 11.500 8 10c0 1.500 1.200 2.500 2.500 2.500S13 11.500 13 10c0 1.500 1.200 2.500 2.500 2.500S18 11.500 18 10c0 1.500 1.200 2.500 2.500 2.500"/></svg>',
  guzellik:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/><path d="M19 17l.8 2.200L22 20l-2.200.8L19 23l-.8-2.200L16 20l2.200-.8z"/></svg>'
};

/* ---------- belgeler ---------- */
function iadeMetni(f){return f.iade_aciklama||(f.iade_kurali==='iade'?'Süresinde iptal edilen randevularda ödenen kapora iade edilir.':'İptal edilen randevularda kapora iade edilmez.')}
function doldur(t,f){
  var nokta='..............................';
  return String(t||'').replace(/\{FIRMA\}/g,f.ad).replace(/\{YETKILI\}/g,f.yetkili_adi||nokta).replace(/\{ADRES\}/g,f.adres||nokta)
    .replace(/\{TELEFON\}/g,f.telefon||nokta).replace(/\{KAPORA\}/g,f.kapora_yuzde).replace(/\{IPTAL_SAAT\}/g,f.iptal_saat).replace(/\{IADE\}/g,iadeMetni(f));
}
function belgeAc(tur){
  var f=S.firm,b,t;
  if(tur==='kvkk'){b='KVKK Aydınlatma Metni';t=doldur(f.kvkk_metni||'Kişisel verileriniz ({FIRMA}) tarafından yalnızca randevunuzu oluşturmak ve sizinle iletişime geçmek amacıyla işlenir. Üçüncü kişilerle paylaşılmaz. Kanun\'un 11. maddesi kapsamındaki haklarınız için {TELEFON} numarasından başvurabilirsiniz.',f)}
  else if(tur==='sozlesme'){b='Mesafeli Hizmet Sözleşmesi';t=doldur(f.sozlesme_metni||'Sözleşme metni henüz girilmemiş.',f)}
  else{b='İptal ve iade koşulları';t='Randevunuzu, randevu saatinden en geç '+f.iptal_saat+' saat öncesine kadar bu sayfadan "Randevumu sorgula" bölümüyle iptal edebilirsiniz.\n\n'+iadeMetni(f)+'\n\nSüre geçtikten sonra iptal için lütfen salonu arayın'+(f.telefon?': '+f.telefon:'')+'.'}
  $('#belgeBaslik').textContent=b;$('#belgeGov').textContent=t;
  var d=$('#belge');if(d.showModal)d.showModal();else d.setAttribute('open','');
}
function buyukAc(url,video){
  $('#buyukIc').innerHTML=video?'<video src="'+esc(url)+'" controls autoplay playsinline></video>':'<img src="'+esc(url)+'" alt="">';
  var d=$('#buyuk');if(d.showModal)d.showModal();else d.setAttribute('open','');
}

/* ---------- veri ---------- */
async function yukle(){
  var f=await q(sb.from('rv_firma_vitrin').select('*').eq('slug',SLUG));
  if(!f||!f.length)throw {mesaj:'bulunamadi'};
  S.firm=f[0];var id=S.firm.id;
  var r=await Promise.all([
    q(sb.from('rv_kategoriler').select('*').eq('firma_id',id).eq('aktif',true).order('sira')),
    q(sb.from('rv_paket_vitrin').select('*').eq('firma_id',id).order('sira')),
    q(sb.from('rv_galeri').select('*').eq('firma_id',id).order('sira',{ascending:false})).catch(function(){return []}),
    q(sb.from('rv_malzemeler').select('*').eq('firma_id',id).order('sira')).catch(function(){return []})
  ]);
  S.kat=r[0]||[];S.paket=r[1]||[];S.galeri=r[2]||[];S.malz=r[3]||[];
}
function cerceve(){
  var f=S.firm;
  document.title=f.ad+' · Randevu';
  $('#salonKisa').textContent=f.ad;
  var hl=$('#hdLogo');
  var lg=f.logo_url||(SLUG==='setrinur'?'img/setrinur-logo.jpg':'');
  if(lg){hl.src=lg;hl.alt=f.ad;hl.hidden=false;$('#salonKisa').className='gizli'}
  var kn=$('#lnkKonum');
  if(f.adres){kn.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(f.adres);kn.hidden=false}
  $('#altYazi').textContent=f.alt_yazi||'';
  var il=[];
  if(f.telefon)il.push('<a href="tel:'+esc(f.telefon.replace(/[^\d+]/g,''))+'">'+esc(f.telefon)+'</a>');
  if(f.instagram)il.push('<a href="https://instagram.com/'+esc(f.instagram.replace(/^@/,''))+'" target="_blank" rel="noopener">@'+esc(f.instagram.replace(/^@/,''))+'</a>');
  if(f.adres)il.push('<span>'+esc(f.adres)+'</span>');
  var eski=$('.ilet');if(eski)eski.remove();
  if(il.length)$('.altBelge').insertAdjacentHTML('beforebegin','<div class="ilet">'+il.join('')+'</div>');
}

/* ---------- yönlendirme ---------- */
async function ayarYukle(){
  try{var r=await sb.rpc('rv_bos_saatler',{p_slug:SLUG,p_bas:bugun(),p_gun:14});S.sa=(r&&!r.error&&r.data)?r.data:null}catch(e){S.sa=null}
}
function route(){
  var h=decodeURIComponent(location.hash.replace(/^#/,''));
  window.scrollTo(0,0);
  sepetGuncelle(0);
  if(h==='sorgula')return vSorgula();
  var m=/^randevum-(.+)$/.exec(h);if(m)return vSonuc(m[1]);
  var k=S.kat.filter(function(x){return x.kod===h})[0];
  if(k){if(k.kod==='guzellik')return ayarYukle().then(function(){if(location.hash==='#guzellik')vForm(k)});return vForm(k)}
  vAna();
}
function git(h){if(location.hash==='#'+h)route();else location.hash='#'+h}

/* ---------- ana sayfa ---------- */
function vAna(){
  var f=S.firm;
  var wa=waLink(f.telefon);
  var html='<section class="hero"><div class="heroIc"><h1>'+esc(f.ad)+'</h1><p>Size en uygun randevu türünü seçin. Birkaç adımda randevunuzu oluşturun.</p>'+
    (f.adres?'<div class="adr">'+esc(f.adres)+'</div>':'')+
    '<div class="eylem"><button type="button" class="btn pembe" id="hAl">Randevu al</button>'+
    (wa?'<a class="btn cerceve" href="'+esc(wa)+'" target="_blank" rel="noopener">WhatsApp</a>':'')+'</div></div></section>';
  if(!S.kat.length)html+='<div class="bos">Şu an randevu alınamıyor. Lütfen daha sonra tekrar deneyin.</div>';
  else html+='<div class="kartlar">'+S.kat.map(function(k){
    return '<button type="button" class="kat" data-k="'+esc(k.kod)+'"><span class="ik">'+(IKON[k.kod]||IKON.salon)+'</span><h3>'+esc(k.ad)+'</h3><p>'+esc(k.aciklama||'')+'</p>'+
      (k.kapora_var?'<span class="rozet kapora">%'+f.kapora_yuzde+' kapora alınır</span>':'<span class="rozet ucret">Ücretsiz</span>')+'<span class="git">Randevu al →</span></button>';
  }).join('')+'</div>';
  html+=galHtml();
  $('#ana').innerHTML=html;
  $$('.kat').forEach(function(b){b.onclick=function(){git(b.dataset.k)}});
  if($('#hAl'))$('#hAl').onclick=function(){var k=$('.kartlar');if(k)k.scrollIntoView({behavior:'smooth',block:'start'})};
  galBagla();
}

/* ---------- randevu formu ---------- */
function waLink(t){
  var d=String(t||'').replace(/\D/g,'');
  if(!d)return '';
  if(d.indexOf('00')===0)d=d.slice(2);
  else if(d.charAt(0)==='0')d='90'+d.slice(1);
  else if(d.length===10)d='90'+d;
  return 'https://wa.me/'+d;
}
function TLon(n){return '₺'+new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(n))}
function fiyatGuzel(p){
  if(p.fiyat==null)return '';
  if(p.guncel_fiyat!=null&&Number(p.guncel_fiyat)<Number(p.fiyat))return '<div class="fy"><s>'+TLon(p.fiyat)+'</s> '+TLon(p.guncel_fiyat)+(p.kampanya_ad?'<em>'+esc(p.kampanya_ad)+'</em>':'')+'</div>';
  return '<div class="fy">'+TLon(p.fiyat)+'</div>';
}
function kartGuzel(p){
  return '<label class="sc gk" data-id="'+p.id+'" data-t="'+p.tur+'"><input type="checkbox" value="'+p.id+'">'+
    '<span class="gkf">'+(p.foto_url?'<img src="'+esc(p.foto_url)+'" alt="" loading="lazy">':'<span class="gkp">'+IKON.guzellik+'</span>')+'</span>'+
    '<span class="gky"><b>'+esc(p.ad)+'</b>'+
    '<span class="gkl">'+fiyatGuzel(p)+(p.sure_dk?'<span class="sr">'+(p.fiyat!=null?'/ ':'')+p.sure_dk+' dakika</span>':'')+'</span>'+
    '<span class="gksp"></span><span class="gkb"><span class="t1">Randevuya ekle</span><span class="t2">✓ Eklendi</span></span></span></label>';
}
function malzHtml(){
  if(!S.malz.length)return '';
  return sliderHtml('mSerit','Kullandığımız malzemeler','Randevunuzdan önce, çalışmalarımızda kullandığımız ürünlere göz atın.',S.malz.map(function(m,i){
    return '<button type="button" class="mz2" data-m="'+i+'"><span class="mf">'+(m.foto_url?'<img src="'+esc(m.foto_url)+'" alt="" loading="lazy">':'<span class="gkp">'+IKON.guzellik+'</span>')+'</span><span class="my"><b>'+esc(m.marka||m.ad)+'</b>'+(m.marka?'<span>'+esc(m.ad)+'</span>':'')+'</span></button>';
  }).join(''),'malzBlok2');
}
function malzBagla(){
  sliderBagla('mSerit',false);
  $$('.mz2').forEach(function(b){b.onclick=function(){var m=S.malz[+b.dataset.m];if(m&&m.foto_url)buyukAc(m.foto_url,false)}});
}
function fiyatHtml(p){
  if(p.fiyat==null)return '';
  if(p.guncel_fiyat!=null&&Number(p.guncel_fiyat)<Number(p.fiyat))return '<div class="fy"><s>'+TL(p.fiyat)+'</s>'+TL(p.guncel_fiyat)+(p.kampanya_ad?'<em>'+esc(p.kampanya_ad)+(p.kampanya_bitis?' · '+new Date(p.kampanya_bitis+'T12:00:00').toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric'})+' tarihine kadar':'')+'</em>':'')+'</div>';
  return '<div class="fy">'+TL(p.fiyat)+'</div>';
}
function kartHtml(p,radio){
  var oz=(p.ozellikler||[]).map(function(o){return '<span>'+esc(o)+'</span>'}).join('');
  var uzun=p.aciklama&&uzunMu(p.aciklama);
  return '<label class="sc'+(radio?' radio':'')+'" data-id="'+p.id+'" data-t="'+p.tur+'"><input type="checkbox" value="'+p.id+'"><span class="tik">✓</span>'+
    (p.foto_url?'<span class="ft"><img src="'+esc(p.foto_url)+'" alt="" loading="lazy"></span>':'')+
    '<span class="ic"><b>'+esc(p.ad)+'</b>'+(p.sure_dk?'<span class="sr">'+p.sure_dk+' dk</span>':'')+
    (p.aciklama?'<small class="ozM">'+esc(ozetMetin(p.aciklama,320))+'</small>':'')+
    fiyatHtml(p)+(oz?'<span class="ch">'+oz+'</span>':'')+
    (uzun?'<button type="button" class="detBtn" aria-expanded="false">Detay <i>▾</i></button>':'')+'</span>'+
    (uzun?'<span class="det" hidden>'+zenginMetin(p.aciklama)+'</span>':'')+'</label>';
}
function vForm(k){
  if(S.formKod!==k.kod){S.sel=[];S.formKod=k.kod}
  var f=S.firm,liste=S.paket.filter(function(p){return p.kategori_id===k.id});
  var sec=liste.filter(function(p){return p.tur==='secenek'}),pak=liste.filter(function(p){return p.tur!=='secenek'});
  var gel=k.kod==='gelinlik',n=1;
  var guzel=k.kod==='guzellik';
  var h;
  if(guzel){
    var wa=waLink(f.telefon),marka=String(f.ad||'').split(' ').slice(0,2).join(' ');
    h='<section class="hero"><div class="heroIc heroGrid"><div class="hSol">'+
      '<button type="button" class="geri" id="geri"><span class="gok">←</span> Randevu türleri</button>'+
      '<h1>'+esc(marka+' '+String(k.ad||'').replace(/\s*Randevusu\s*$/i,''))+'</h1>'+
      '<p>'+esc(k.aciklama||'')+'</p>'+(f.adres?'<div class="adr">'+esc(f.adres)+'</div>':'')+
      '<div class="eylem"><button type="button" class="btn pembe" id="hAl2">Randevu al</button>'+(wa?'<a class="btn cerceve" href="'+esc(wa)+'" target="_blank" rel="noopener">WhatsApp</a>':'')+'</div></div>'+
      '<aside class="hKart"><h3>En yakın saatler</h3><p class="hAlt">Randevu talebiniz salon tarafından onaylanır.</p>'+
      '<div class="hSaat" id="hSaat">'+enYakin(6).map(function(x,i){return '<button type="button" class="hs" data-i="'+i+'"><small>'+x.g+'</small><b>'+x.s+'</b></button>'}).join('')+'</div>'+
      '<button type="button" class="btn pri blok" id="hSec">Diğer gün ve saatler</button></aside></div></section>';
    h+=malzHtml()+galHtml();
  }else{
    h='<button type="button" class="geri" id="geri"><span class="gok">←</span> Randevu türleri</button>'+
     '<section class="kutu"><h2>'+esc(k.ad)+'</h2><p class="acik">'+esc(k.aciklama||'')+'</p>'+
     (k.kapora_var?'<span class="rozet kapora">%'+f.kapora_yuzde+' kapora alınır</span>':'<span class="rozet ucret">Ücretsiz randevu</span>')+'</section>';
  }
  var gruplu=!gel&&liste.some(function(p){return p.grup});
  if(liste.length){
    if(gruplu){
      var gAd=[],gMap={};
      liste.forEach(function(p){var g=p.grup||'Diğer';if(!gMap[g]){gMap[g]=[];gAd.push(g)}gMap[g].push(p)});
      h+='<section class="hizBlok" id="hizBlok"><h2 class="hizBas">'+(guzel?'Hizmetlerimiz':'<span class="adim">'+(n++)+'</span>Hizmet seçin')+'</h2>'+(guzel?'<p class="acik hizAlt">Hizmetinizi seçin, tarih ve saati belirleyin, randevunuzu 1 dakikada alın.</p>':'')+
        (gAd.length>1?'<div class="chipSat" id="chipSat"><button type="button" class="chip on" data-g="-1">Tümü</button>'+gAd.map(function(g,i){return '<button type="button" class="chip" data-g="'+i+'">'+esc(g)+'</button>'}).join('')+'</div>':'')+
        gAd.map(function(g,i){return '<div class="gsec" data-gi="'+i+'"><h3 class="grupAd">'+esc(g)+'</h3><div class="gGrid">'+gMap[g].map(kartGuzel).join('')+'</div></div>'}).join('')+
        '</section>';
    }else{
      h+='<section class="kutu'+(gel?' gelBlok':'')+'"><h3><span class="adim">'+(n++)+'</span>'+(gel?'Ne ile ilgileniyorsunuz?':'Hizmet seçin')+'</h3>';
      if(gel){
        if(sec.length)h+='<p class="acik">Denemek istediğiniz ürünleri işaretleyin (birden fazla seçebilirsiniz).</p><div class="sec gelListe">'+sec.map(function(p){return kartHtml(p,false)}).join('')+'</div>';
        if(pak.length)h+='<p class="acik" style="margin-top:18px">Ya da hazır bir paket seçin (isteğe bağlı).</p><div class="sec gelListe">'+pak.map(function(p){return kartHtml(p,true)}).join('')+'</div>';
      }else h+='<div class="sec gelListe">'+liste.map(function(p){return kartHtml(p,false)}).join('')+'</div>';
      h+='</section>';
    }
  }
  h+='<section class="kutu" id="tarihKutu" style="margin-top:18px"><h3><span class="adim">'+(n++)+'</span>Tarih ve saat</h3><div class="satir2">'+
    '<div class="alan"><label class="al" for="fTarih">Tarih</label><input type="date" id="fTarih" min="'+bugun()+'"></div>'+
    '<div class="alan"><label class="al" for="fSaat">Saat</label><select id="fSaat"><option value="">Saat seçin</option>'+saatler()+'</select></div></div></section>';
  h+='<section class="kutu"><h3><span class="adim">'+(n++)+'</span>Bilgileriniz</h3><div class="satir2">'+
    '<div class="alan"><label class="al" for="fAd">Ad</label><input id="fAd" autocomplete="given-name" maxlength="60"></div>'+
    '<div class="alan"><label class="al" for="fSoyad">Soyad</label><input id="fSoyad" autocomplete="family-name" maxlength="60"></div>'+
    '<div class="alan"><label class="al" for="fTel">Telefon</label><input id="fTel" type="tel" inputmode="tel" autocomplete="tel" placeholder="05xx xxx xx xx" maxlength="20"></div>'+
    '<div class="alan"><label class="al" for="fMail">E-posta <span class="ipucu">(isteğe bağlı)</span></label><input id="fMail" type="email" autocomplete="email" maxlength="120"></div></div>'+
    '<div class="alan"><label class="al" for="fNot">Notunuz <span class="ipucu">(isteğe bağlı)</span></label><textarea id="fNot" maxlength="600"></textarea></div></section>';
  h+='<section class="kutu"><div class="ozet" id="ozet"></div>'+kaporaBilgi(k)+
    '<label class="onay"><input type="checkbox" id="fKvkk"><span><button type="button" class="lnk" data-belge="kvkk">KVKK Aydınlatma Metni</button>\'ni okudum, kişisel verilerimin işlenmesini kabul ediyorum.</span></label>'+
    (k.kapora_var?'<label class="onay"><input type="checkbox" id="fSoz"><span><button type="button" class="lnk" data-belge="sozlesme">Mesafeli Hizmet Sözleşmesi</button>\'ni okudum, kabul ediyorum.</span></label>':'')+
    '<div id="fHata"></div><button type="button" class="btn pri blok" id="fGonder">Randevu oluştur</button></section>';
  if(gruplu)h+='<div class="secBar" id="secBar" hidden><span id="secSay"></span><button type="button" class="btn" id="secDevam">Devam et</button></div><div style="height:60px"></div>';
  if(guzel){var en=enYakin(1)[0];if(en)h+='<div class="pop" id="pop"><button type="button" class="popx" id="popx" aria-label="Kapat">×</button><small>En yakın saat</small><b>'+en.g+' · '+en.s+'</b><button type="button" class="btn pri blok" id="popAl">Randevu al</button></div>';}
  $('#ana').innerHTML=h;
  $('#geri').onclick=function(){git('')};
  if($('#hAl2'))$('#hAl2').onclick=$('#hSec').onclick=function(){var x=$('#hizBlok');if(x)x.scrollIntoView({behavior:'smooth',block:'start'})};
  if(guzel&&$('#fTarih')){
    $('#fTarih').onchange=function(){
      var t=this.value,c=saAyar(),sa=$('#fSaat'),eski=sa.value;
      if(t&&gunKapali(t,c)){toast('Salon bu gün kapalı. Lütfen başka bir gün seçin.');this.value='';t=''}
      sa.innerHTML='<option value="">Saat seçin</option>'+saatler(t,true);
      if(eski&&!(t&&doluMu(t,eski,c)))sa.value=eski;
    };
  }
  if(guzel){
    var yak=enYakin(6);
    var sec=function(x){
      var t=$('#fTarih'),sa=$('#fSaat');if(t){t.value=x.t;if(t.onchange)t.onchange()}if(sa)sa.value=x.s;
      var k2=$('#tarihKutu');if(k2)k2.scrollIntoView({behavior:'smooth',block:'start'});
      toast(S.sel.length?'Tarih ve saat seçildi.':'Tarih ve saat seçildi. Lütfen hizmet de seçin.');
    };
    $$('.hs').forEach(function(b){b.onclick=function(){sec(yak[+b.dataset.i])}});
    if($('#popAl'))$('#popAl').onclick=function(){sec(yak[0])};
    if($('#popx'))$('#popx').onclick=function(){$('#pop').hidden=true};
  }
  malzBagla();galBagla();
  $$('.chip').forEach(function(c){c.onclick=function(){
    $$('.chip').forEach(function(x){x.classList.toggle('on',x===c)});
    $$('.gsec').forEach(function(s){s.hidden=!(c.dataset.g==='-1'||s.dataset.gi===c.dataset.g)});
  }});
  $$('.detBtn').forEach(function(b){b.onclick=function(e){
    e.preventDefault();e.stopPropagation();
    var d=b.closest('.sc').querySelector('.det'),a=d.hidden;d.hidden=!a;
    b.setAttribute('aria-expanded',a?'true':'false');b.innerHTML=(a?'Detayı kapat <i>▴</i>':'Detay <i>▾</i>');
    b.closest('.sc').classList.toggle('acik2',a);
  }});
  $$('.det').forEach(function(d){d.onclick=function(e){e.preventDefault();e.stopPropagation()}});
  $$('.ayr').forEach(function(b){b.onclick=function(e){
    e.preventDefault();e.stopPropagation();
    var y=b.closest('.gky'),a=y.classList.toggle('ac');b.textContent=a?'Kapat':'Ayrıntı';
  }});
  if($('#secDevam'))$('#secDevam').onclick=function(){$('#tarihKutu').scrollIntoView({behavior:'smooth',block:'start'})};
  $$('.sc').forEach(function(l){
    var inp=$('input',l);inp.checked=S.sel.indexOf(l.dataset.id)>=0;l.classList.toggle('on',inp.checked);
    inp.onchange=function(){
      var id=l.dataset.id,i=S.sel.indexOf(id);
      if(inp.checked){
        if(gel&&l.dataset.t==='paket')S.sel=S.sel.filter(function(x){var p=liste.filter(function(y){return y.id===x})[0];return !(p&&p.tur==='paket')});
        if(S.sel.indexOf(id)<0)S.sel.push(id);
      }else if(i>=0)S.sel.splice(i,1);
      $$('.sc').forEach(function(c){var on=S.sel.indexOf(c.dataset.id)>=0;$('input',c).checked=on;c.classList.toggle('on',on)});
      ozetle(k,liste);
    };
  });
  ozetle(k,liste);
  $('#fGonder').onclick=function(){gonder(k,liste)};
}
function saatler(tar,guzel){var o='',c=guzel?saAyar():{bas:540,bit:1170,kap:1,kapali:[]};for(var s=c.bas;s<=c.bit;s+=30){var t=hhmm(s),dolu=guzel&&tar&&doluMu(tar,t,c);o+='<option value="'+t+'"'+(dolu?' disabled':'')+'>'+t+(dolu?' (dolu)':'')+'</option>'}return o}
function saAyar(){
  var a=(S.sa&&S.sa.ayar)||{};
  function dk(t,v){var m=/^(\d{1,2}):(\d{2})/.exec(t||'');return m?(+m[1])*60+(+m[2]):v}
  return {bas:dk(a.bas,540),bit:dk(a.bit,1170),kapali:a.kapali||[],kap:Math.max(1,parseInt(a.kapasite,10)||1)};
}
function hhmm(m){return ('0'+Math.floor(m/60)).slice(-2)+':'+('0'+m%60).slice(-2)}
function gunKapali(tar,c){var d=new Date(tar+'T12:00:00').getDay();return c.kapali.indexOf(d)>=0}
function doluMu(tar,sa,c){var g=S.sa&&S.sa.dolu&&S.sa.dolu[tar];return !!(g&&(+g[sa]||0)>=c.kap)}
function enYakin(n){
  var tz={timeZone:'Europe/Istanbul'},now=new Date(),out=[],c=saAyar();
  var bug=now.toLocaleDateString('sv-SE',tz);
  var hm=now.toLocaleTimeString('en-GB',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hour12:false}).split(':');
  var dk=(+hm[0])*60+(+hm[1])+30;
  for(var gun=0;gun<14&&out.length<n;gun++){
    var d=new Date(bug+'T12:00:00');d.setDate(d.getDate()+gun);
    var tar=d.toLocaleDateString('sv-SE');
    if(gunKapali(tar,c))continue;
    for(var m=c.bas;m<=c.bit&&out.length<n;m+=30){
      if(gun===0&&m<dk)continue;
      if(doluMu(tar,hhmm(m),c))continue;
      out.push({t:tar,s:hhmm(m),g:gun===0?'Bugün':gun===1?'Yarın':d.toLocaleDateString('tr-TR',{day:'numeric',month:'long'})});
    }
  }
  return out;
}
function sepetGuncelle(n){var b=$('#sepetSay');if(!b)return;b.textContent=n;b.hidden=!n}
function kaporaBilgi(k){
  var f=S.firm;
  if(!k.kapora_var)return '<div class="kapBilgi ucretli"><p><b>Ücretsiz randevu.</b> Bu randevu için ödeme alınmaz. Talebiniz salon tarafından onaylanır.</p></div>';
  return '<div class="kapBilgi"><span class="rozet kapora">%'+f.kapora_yuzde+' kapora alınır</span>'+
    '<ol><li>“Randevu oluştur” düğmesine basın. Randevu kodunuz ve ödeme (IBAN) bilgisi ekranda görünür.</li>'+
    '<li>Kaporayı havale/EFT ile yatırın, açıklamaya randevu kodunuzu yazın.</li>'+
    '<li>Salon ödemeyi görünce randevunuzu onaylar. Durumunu “Randevumu sorgula” bölümünden takip edebilirsiniz.</li></ol></div>';
}
function ozetle(k,liste){
  var secili=liste.filter(function(p){return S.sel.indexOf(p.id)>=0});
  var top=secili.reduce(function(a,p){return a+(p.guncel_fiyat!=null?Number(p.guncel_fiyat):0)},0);
  var kap=k.kapora_var&&top>0?Math.round(top*S.firm.kapora_yuzde)/100:0;
  var h='';
  if(!secili.length)h='<div class="ipucu" style="margin:0">'+(liste.length?'Henüz seçim yapmadınız.':'Bu randevu için seçim gerekmez.')+'</div>';
  else h=secili.map(function(p){return '<div class="s"><span>'+esc(p.ad)+'</span><b>'+(p.guncel_fiyat!=null?TL(p.guncel_fiyat):'')+'</b></div>'}).join('');
  if(top>0)h+='<div class="s t"><span>Toplam</span><span>'+TL(top)+'</span></div>';
  if(k.kapora_var&&secili.length&&!(top>0))h+='<div class="ipucu">Kapora tutarı, seçtiğiniz hizmetin fiyatına göre salon tarafından size bildirilir.</div>';
  if(kap>0)h+='<div class="s"><span>Şimdi ödenecek kapora (%'+S.firm.kapora_yuzde+')</span><b>'+TL(kap)+'</b></div><div class="ipucu">Randevu oluşturunca IBAN bilgisi gösterilir. Kapora yatırıldıktan sonra salon randevunuzu onaylar.</div>';
  $('#ozet').innerHTML=h;
  sepetGuncelle(secili.length);
  var pp=$('#pop');if(pp&&secili.length)pp.hidden=true;
  var bar=$('#secBar');
  if(bar){bar.hidden=!secili.length;$('#secSay').textContent=secili.length+' seçili'+(top>0?' · '+TL(top):'')}
}
var HATA={isim:'Ad ve soyad en az 2 harf olmalı.',telefon:'Geçerli bir telefon numarası yazın.',kvkk:'KVKK metnini onaylamalısınız.',sozlesme:'Sözleşmeyi onaylamalısınız.',tarih:'Geçmiş bir tarih seçilemez.',cok_fazla:'Kısa sürede çok fazla randevu oluşturuldu. Lütfen biraz sonra deneyin.',gecersiz:'Bilgilerde bir sorun var. Tarih, saat ve telefonu kontrol edin.',kategori_yok:'Bu randevu türü şu an kapalı.',firma_yok:'Randevu sayfası bulunamadı.'};
async function gonder(k,liste){
  var ad=$('#fAd').value.trim(),so=$('#fSoyad').value.trim(),tel=$('#fTel').value.trim(),tar=$('#fTarih').value,saat=$('#fSaat').value;
  var hata=$('#fHata');hata.innerHTML='';
  function bildir(m){hata.innerHTML='<div class="mesaj hata">'+esc(m)+'</div>';hata.scrollIntoView({behavior:'smooth',block:'center'})}
  if(k.kod==='guzellik'&&liste.length&&!S.sel.length)return bildir('Lütfen en az bir hizmet seçin.');
  if(!tar)return bildir('Lütfen tarih seçin.');
  if(tar<bugun())return bildir(HATA.tarih);
  if(!saat)return bildir('Lütfen saat seçin.');
  if(ad.length<2||so.length<2)return bildir(HATA.isim);
  if(tel.replace(/\D/g,'').length<10)return bildir(HATA.telefon);
  if(!$('#fKvkk').checked)return bildir(HATA.kvkk);
  if(k.kapora_var&&!$('#fSoz').checked)return bildir(HATA.sozlesme);
  var btn=$('#fGonder');btn.disabled=true;btn.textContent='Gönderiliyor…';
  try{
    var r=await sb.rpc('rv_randevu_olustur',{p:{firma:SLUG,kategori:k.kod,paket_ids:S.sel.slice(),ad:ad,soyad:so,telefon:tel,email:$('#fMail').value.trim(),tarih:tar,saat:saat,not:$('#fNot').value.trim(),kvkk:true,sozlesme:k.kapora_var?$('#fSoz').checked:false}});
    if(r.error)throw r.error;
    var d=r.data;
    if(!d||!d.ok){btn.disabled=false;btn.textContent='Randevu oluştur';return bildir(HATA[d&&d.hata]||'Randevu oluşturulamadı. Lütfen tekrar deneyin.')}
    sakla('rv_son',d.kod);S.sel=[];S.formKod=null;
    git('randevum-'+d.kod);
  }catch(e){btn.disabled=false;btn.textContent='Randevu oluştur';bildir('Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.')}
}

/* ---------- sonuç / sorgu / iptal ---------- */
var DURUM={beklemede:['Onay bekleniyor','d-w'],odeme_bekliyor:['Kapora bekleniyor','d-w'],onaylandi:['Onaylandı','d-ok'],tamamlandi:['Tamamlandı','d-g'],gelmedi:['Gelmedi','d-g'],iptal:['İptal edildi','d-b'],reddedildi:['Reddedildi','d-b']};
async function vSonuc(kod,mesaj){
  $('#ana').innerHTML='<div class="yuk">Yükleniyor…</div>';
  var d;try{var r=await sb.rpc('rv_randevu_sorgula',{p_kod:kod});if(r.error)throw r.error;d=r.data}catch(e){$('#ana').innerHTML='<div class="kutu"><div class="mesaj hata">Bağlantı kurulamadı.</div><button class="btn" id="geri">Ana sayfa</button></div>';$('#geri').onclick=function(){git('')};return}
  if(!d||!d.ok){$('#ana').innerHTML='<div class="kutu"><h2>Randevu bulunamadı</h2><p class="acik">Kodu kontrol edip tekrar deneyin.</p><div class="satirBtn"><button class="btn pri" id="gSor">Tekrar sorgula</button><button class="btn" id="geri">Ana sayfa</button></div></div>';$('#gSor').onclick=function(){git('sorgula')};$('#geri').onclick=function(){git('')};return}
  var du=DURUM[d.durum]||[d.durum,'d-g'];
  var kal=(d.kalemler||[]).map(function(x){return esc(x.ad)}).join(', ');
  var h=(mesaj?'<div class="mesaj ok">'+esc(mesaj)+'</div>':'')+
   '<div class="kodKutu"><small>Randevu kodunuz</small><div class="kod">'+esc(d.kod)+'</div><span class="durum '+du[1]+'">'+esc(du[0])+'</span><div class="ipucu" style="color:#cfd8f5;margin-top:10px">Bu kodu not alın; randevunuzu bununla sorgulayabilir ve iptal edebilirsiniz.</div>'+
   '<div class="satirBtn" style="justify-content:center"><button class="btn altin" id="kopKod">Kodu kopyala</button></div></div>'+
   '<section class="kutu" style="margin-top:18px"><h3>Randevu bilgileri</h3>'+
   '<div class="bilgiSat"><span>Ad</span><b>'+esc(d.ad)+'</b></div>'+
   '<div class="bilgiSat"><span>Randevu türü</span><b>'+esc(d.kategori)+'</b></div>'+
   (kal?'<div class="bilgiSat"><span>Seçimleriniz</span><b>'+kal+'</b></div>':'')+
   '<div class="bilgiSat"><span>Tarih</span><b>'+esc(tarihUzun(d.tarih))+(d.saat?' · '+esc(String(d.saat).slice(0,5)):'')+'</b></div>'+
   (Number(d.toplam)>0?'<div class="bilgiSat"><span>Toplam</span><b>'+TL(d.toplam)+'</b></div>':'')+
   (Number(d.kapora)>0?'<div class="bilgiSat"><span>Kapora</span><b>'+TL(d.kapora)+(d.kapora_odendi?' (alındı)':'')+'</b></div>':'')+
   '</section>';
  if(d.durum==='odeme_bekliyor'&&d.iban){
    h+='<section class="ibanKutu"><b>Kapora ödemesi</b><p class="acik" style="margin:6px 0 0">'+TL(d.kapora)+' tutarındaki kaporayı aşağıdaki hesaba havale/EFT ile yatırın. Açıklama kısmına <b>'+esc(d.kod)+'</b> yazın. Ödeme kontrol edilince randevunuz onaylanır.</p>'+
      (d.iban.banka?'<div class="ipucu">Banka: '+esc(d.iban.banka)+'</div>':'')+(d.iban.hesap_sahibi?'<div class="ipucu">Hesap sahibi: '+esc(d.iban.hesap_sahibi)+'</div>':'')+
      '<div class="ibanNo">'+esc(fmtIban(d.iban.iban))+'</div><div class="satirBtn" style="margin-top:6px"><button class="btn altin" id="kopIban">IBAN\'ı kopyala</button></div></section>';
  }else if(d.durum==='beklemede'){
    h+='<div class="mesaj bilgi">Randevu talebiniz alındı. Salon onayladığında randevunuz kesinleşir.</div>';
    var kt=S.kat.filter(function(x){return x.ad===d.kategori})[0];
    if(kt&&kt.kapora_var&&!(Number(d.kapora)>0))h+='<div class="mesaj uyari"><b>%'+S.firm.kapora_yuzde+' kapora alınır.</b> Kapora tutarı ve ödeme bilgisi için salon sizinle iletişime geçecek'+(S.firm.telefon?' ya da arayabilirsiniz: <b>'+esc(S.firm.telefon)+'</b>':'')+'.</div>';
  }
  else if(d.durum==='onaylandi')h+='<div class="mesaj ok">Randevunuz onaylandı. Sizi bekliyoruz.</div>';
  if(d.iade_durumu==='iade_edilecek')h+='<div class="mesaj bilgi">Kaporanız iade edilecek.</div>';
  else if(d.iade_durumu==='iade_edildi')h+='<div class="mesaj ok">Kaporanız iade edildi.</div>';
  else if(d.iade_durumu==='iade_yok')h+='<div class="mesaj uyari">Bu iptalde kapora iadesi yapılmıyor.</div>';
  h+='<div id="iptalAlan"></div>';
  if(['beklemede','odeme_bekliyor','onaylandi'].indexOf(d.durum)>=0){
    if(d.iptal_edilebilir)h+='<div class="satirBtn"><button class="btn bad" id="iptalBtn">Randevuyu iptal et</button></div>';
    else h+='<div class="mesaj uyari">Randevu saatine '+d.iptal_saat+' saatten az kaldığı için sistemden iptal edilemiyor.'+(d.telefon?' Lütfen salonu arayın: <b>'+esc(d.telefon)+'</b>':'')+'</div>';
  }
  h+='<div class="satirBtn"><button class="btn" id="geri">Ana sayfa</button></div>';
  $('#ana').innerHTML=h;
  $('#geri').onclick=function(){git('')};
  $('#kopKod').onclick=function(){kopyala(d.kod)};
  if($('#kopIban'))$('#kopIban').onclick=function(){kopyala(String(d.iban.iban).replace(/\s+/g,''))};
  if($('#iptalBtn'))$('#iptalBtn').onclick=function(){
    $('#iptalAlan').innerHTML='<div class="mesaj uyari"><b>Randevu iptal edilsin mi?</b><br>'+(Number(d.kapora)>0&&d.kapora_odendi?esc(d.iade_kurali==='iade'?(d.iade_aciklama||'Süresinde iptalde kapora iade edilir.'):'Bu salonda iptal edilen randevularda kapora iade edilmez.'):'Bu işlem geri alınamaz.')+
      '<div class="satirBtn"><button class="btn bad" id="iptalEvet">Evet, iptal et</button><button class="btn" id="iptalHayir">Vazgeç</button></div></div>';
    $('#iptalBtn').hidden=true;
    $('#iptalHayir').onclick=function(){$('#iptalAlan').innerHTML='';$('#iptalBtn').hidden=false};
    $('#iptalEvet').onclick=async function(){
      this.disabled=true;
      try{var r=await sb.rpc('rv_randevu_iptal',{p_kod:d.kod});if(r.error)throw r.error;var x=r.data;
        if(x&&x.ok)return vSonuc(d.kod,'Randevunuz iptal edildi.');
        $('#iptalAlan').innerHTML='<div class="mesaj hata">'+(x&&x.hata==='sure_gecti'?'İptal süresi geçti.'+(x.telefon?' Lütfen salonu arayın: '+esc(x.telefon):''):'İptal edilemedi.')+'</div>';
      }catch(e){$('#iptalAlan').innerHTML='<div class="mesaj hata">Bağlantı kurulamadı.</div>'}
    };
  };
}
function vSorgula(){
  $('#ana').innerHTML='<button type="button" class="geri" id="geri">← Ana sayfa</button><section class="kutu"><h2>Randevumu sorgula</h2><p class="acik">Randevu oluştururken size verilen 8 haneli kodu yazın.</p>'+
    '<div class="sorguKutu"><input id="sKod" maxlength="8" autocomplete="off" placeholder="ÖRN: AB12CD34" value="'+esc(oku('rv_son')||'')+'"><button class="btn pri" id="sBtn">Sorgula</button></div><div id="sHata"></div></section>';
  $('#geri').onclick=function(){git('')};
  async function sor(){
    var kod=$('#sKod').value.trim().toUpperCase();
    if(kod.length<4){$('#sHata').innerHTML='<div class="mesaj hata">Lütfen kodu yazın.</div>';return}
    try{var r=await sb.rpc('rv_randevu_sorgula',{p_kod:kod});if(r.error)throw r.error;
      if(r.data&&r.data.ok)return git('randevum-'+kod);
      $('#sHata').innerHTML='<div class="mesaj hata">Bu koda ait randevu bulunamadı.</div>';
    }catch(e){$('#sHata').innerHTML='<div class="mesaj hata">Bağlantı kurulamadı.</div>'}
  }
  $('#sBtn').onclick=sor;$('#sKod').onkeydown=function(e){if(e.key==='Enter')sor()};
}

/* ---------- başlangıç ---------- */
document.addEventListener('click',function(e){var b=e.target.closest('[data-belge]');if(b){e.preventDefault();belgeAc(b.dataset.belge)}});
$('#belgeKapat').onclick=function(){$('#belge').close()};
$('#buyukKapat').onclick=function(){$('#buyuk').close();$('#buyukIc').innerHTML=''};
$('#belge').addEventListener('click',function(e){if(e.target===this)this.close()});
$('#buyuk').addEventListener('click',function(e){if(e.target===this){this.close();$('#buyukIc').innerHTML=''}});
$('#logo').onclick=function(e){e.preventDefault();git('')};
$('#lnkSorgula').onclick=function(e){e.preventDefault();git('sorgula')};
$('#lnkHiz').onclick=function(e){e.preventDefault();var x=$('#hizBlok')||$('.kartlar');if(x)x.scrollIntoView({behavior:'smooth',block:'start'})};
$('#lnkSepet').onclick=function(){
  var x=(S.sel.length&&$('#tarihKutu'))||$('#hizBlok')||$('.kartlar');
  if(!S.sel.length&&$('#hizBlok'))toast('Henüz hizmet seçmediniz.');
  if(x)x.scrollIntoView({behavior:'smooth',block:'start'});
};
$('#lnkAl').onclick=function(e){e.preventDefault();git('');setTimeout(function(){var k=$('.kartlar');if(k)k.scrollIntoView({behavior:'smooth',block:'start'})},60)};
window.addEventListener('hashchange',function(){if(S.firm)route()});
(async function(){
  try{await yukle();cerceve();route()}
  catch(e){
    var yok=e&&e.mesaj==='bulunamadi';
    $('#ana').innerHTML='<div class="kutu"><h2>'+(yok?'Sayfa bulunamadı':'Bağlantı kurulamadı')+'</h2><p class="acik">'+(yok?'Bu randevu adresi geçerli değil.':'İnternet bağlantınızı kontrol edip sayfayı yenileyin.')+'</p></div>';
  }
})();
})();
