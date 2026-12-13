/* Salon Paneli — randevu, hizmet (kampanya hizmet kartının içinde), galeri, malzeme, ayarlar */
(function(){
'use strict';
var CFG=window.RV;
var sb=supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_KEY);
var S={user:null,firms:[],firm:null,kat:[],paket:[],rand:[],view:'randevular',katSec:null,
  f:{durum:'',kat:'',bas:'',bit:'',ara:''},bekleyen:0,sonBekleyen:null};
var VIEWS=['randevular','hizmetler','galeri','malzemeler','ayarlar'];

/* ---------- yardımcılar ---------- */
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function TL(n){return n==null||n===''?'':new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(n))+' ₺'}
function bugun(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'})}
function dt(t){return new Date(t+'T12:00:00')}
function tarihUzun(t){return t?dt(t).toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long'}):''}
function tarihKisa(t){return t?dt(t).toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric'}):''}
function zamanKisa(z){return z?new Date(z).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove('on')},2800)}
async function q(p){var r=await p;if(r&&r.error)throw r.error;return r.data}
function hataMetni(e){
  var m=(e&&e.message)||String(e);
  if(/rv_[a-z_]+/.test(m)&&/(does not exist|schema cache|Could not find)/i.test(m))return 'Veritabanı henüz kurulmamış. SQL dosyası çalıştırılmalı.';
  if(/row-level security|permission denied/i.test(m))return 'Bu işlem için yetkiniz yok.';
  if(/duplicate key/i.test(m))return 'Bu kayıt zaten var.';
  if(/Failed to fetch|NetworkError/i.test(m))return 'İnternet bağlantısı kurulamadı. Tekrar deneyin.';
  return m;
}
function uid(){return Math.random().toString(36).slice(2,10).toUpperCase().padEnd(8,'X')}
function telDigits(t){var d=String(t||'').replace(/\D/g,'');if(d.indexOf('0')===0)d='90'+d.slice(1);else if(d.length===10)d='90'+d;return d}
function fmtIban(s){return String(s||'').replace(/\s+/g,'').toUpperCase().replace(/(.{4})/g,'$1 ').trim()}

/* ---------- modal ---------- */
var dlg=$('#modal'),dlgIc=$('#modalIc');
function modalAc(baslik,govde,opt){
  opt=opt||{};
  dlgIc.innerHTML='<div class="modalBas"><h3>'+esc(baslik)+'</h3><button type="button" class="x" data-kapat aria-label="Kapat">×</button></div>'+
    '<div class="modalGov"><div id="mHata"></div>'+govde+'</div>'+
    '<div class="modalAlt">'+(opt.vazgec===false?'':'<button type="button" class="btn" data-kapat>'+esc(opt.vazgecAd||'Vazgeç')+'</button>')+
    (opt.kaydet===false?'':'<button type="button" class="btn pri" id="mKaydet">'+esc(opt.kaydetAd||'Kaydet')+'</button>')+'</div>';
  $$('[data-kapat]',dlgIc).forEach(function(b){b.onclick=function(){dlg.close()}});
  var kb=$('#mKaydet',dlgIc);
  if(kb&&opt.onSave){kb.onclick=async function(){
    kb.disabled=true;var eski=kb.textContent;kb.textContent='Kaydediliyor…';$('#mHata').innerHTML='';
    try{var ok=await opt.onSave();if(ok!==false)dlg.close();}
    catch(e){$('#mHata').innerHTML='<div class="mesaj hata">'+esc(hataMetni(e))+'</div>';var gv=$('.modalGov',dlgIc);if(gv)gv.scrollTop=0}
    kb.disabled=false;kb.textContent=eski;}}
  if(!dlg.open)dlg.showModal();
  return dlgIc;
}
function modalHata(m){$('#mHata').innerHTML='<div class="mesaj hata">'+esc(m)+'</div>';var gv=$('.modalGov',dlgIc);if(gv)gv.scrollTop=0}
function sor(mesaj,opt){
  opt=opt||{};
  return new Promise(function(res){
    var sonuc=null;
    dlgIc.innerHTML='<div class="modalBas"><h3>'+esc(opt.baslik||'Emin misiniz?')+'</h3><button type="button" class="x" data-kapat>×</button></div>'+
      '<div class="modalGov"><p style="margin:14px 0">'+esc(mesaj)+'</p></div>'+
      '<div class="modalAlt"><button type="button" class="btn" data-kapat>Vazgeç</button>'+
      (opt.hayir?'<button type="button" class="btn" id="sHayir">'+esc(opt.hayir)+'</button>':'')+
      '<button type="button" class="btn '+(opt.tehlike?'bad':'pri')+'" id="sEvet">'+esc(opt.evet||'Evet')+'</button></div>';
    $$('[data-kapat]',dlgIc).forEach(function(b){b.onclick=function(){dlg.close()}});
    $('#sEvet').onclick=function(){sonuc='evet';dlg.close()};
    if(opt.hayir)$('#sHayir').onclick=function(){sonuc='hayir';dlg.close()};
    dlg.onclose=function(){dlg.onclose=null;res(sonuc)};
    if(!dlg.open)dlg.showModal();
  });
}

/* ---------- görsel / dosya ---------- */
async function kucult(file,max,kal){
  var bmp=await createImageBitmap(file);
  var r=Math.min(1,max/Math.max(bmp.width,bmp.height));
  var c=document.createElement('canvas');c.width=Math.round(bmp.width*r);c.height=Math.round(bmp.height*r);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return new Promise(function(res){c.toBlob(res,'image/jpeg',kal||.82)});
}
async function dosyaYukle(file,klasor){
  var blob=file,ext;
  if(/^image\//.test(file.type)){blob=await kucult(file,1600,.82);ext='jpg'}
  else ext=((file.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,''))||'mp4';
  var yol=S.firm.id+'/'+klasor+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
  var r=await sb.storage.from('randevu').upload(yol,blob,{contentType:blob.type||file.type,cacheControl:'31536000'});
  if(r.error)throw r.error;
  return sb.storage.from('randevu').getPublicUrl(yol).data.publicUrl;
}
async function dosyaSil(url){
  if(!url)return;var i=url.indexOf('/randevu/');if(i<0)return;
  try{await sb.storage.from('randevu').remove([decodeURIComponent(url.slice(i+9).split('?')[0])])}catch(e){}
}

/* ---------- fiyat / kampanya (kampanya hizmet kartının içinde) ---------- */
function kampDurum(p){
  if(p.kamp_fiyat==null||!p.kamp_bas||!p.kamp_bit)return null;
  var b=bugun();return b<p.kamp_bas?'yaklasan':(b>p.kamp_bit?'bitti':'aktif');
}
function efektif(p){
  if(p.fiyat==null)return {guncel:null,kamp:null};
  if(kampDurum(p)==='aktif')return {guncel:Math.min(Number(p.fiyat),Number(p.kamp_fiyat)),kamp:'Kampanya'};
  return {guncel:Number(p.fiyat),kamp:null};
}
function fiyatHtml(p){
  if(p.fiyat==null)return '';
  if(Number(p.fiyat)===0)return '<div class="fiyat">Ücretsiz</div>';
  var d=kampDurum(p),h;
  if(d==='aktif'&&Number(p.kamp_fiyat)<Number(p.fiyat))h='<div class="fiyat"><s>'+TL(p.fiyat)+'</s>'+TL(p.kamp_fiyat)+'<small>Kampanya · '+tarihKisa(p.kamp_bit)+' tarihine kadar</small></div>';
  else h='<div class="fiyat">'+TL(p.fiyat)+'</div>';
  if(d==='yaklasan')h+='<div class="kampSat bekle">Kampanya: '+TL(p.kamp_fiyat)+' · '+tarihKisa(p.kamp_bas)+' – '+tarihKisa(p.kamp_bit)+'</div>';
  if(d==='bitti')h+='<div class="kampSat bitti">Kampanya bitti ('+tarihKisa(p.kamp_bit)+')</div>';
  return h;
}

function girisGoster(){$('#uygulama').hidden=true;$('#giris').hidden=false}
function gMesaj(t,tur){$('#gMsg').innerHTML=t?'<div class="mesaj '+(tur||'hata')+'">'+esc(t)+'</div>':''}
function authHata(e){
  var m=(e&&e.message)||'';
  if(/Invalid login/i.test(m))return 'E-posta veya şifre hatalı.';
  if(/not confirmed/i.test(m))return 'E-posta adresi henüz onaylanmamış. Gelen kutunuzdaki onay bağlantısına tıklayın.';
  if(/already registered|already been registered/i.test(m))return 'Bu e-posta ile zaten hesap var. Giriş yapın.';
  if(/Password should be/i.test(m))return 'Şifre en az 8 karakter olmalı.';
  if(/rate limit|too many/i.test(m))return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.';
  return hataMetni(e);
}
function girisKur(){
  $$('.pw').forEach(function(w){var i=$('input',w),b=$('.goz',w);b.onclick=function(){var g=i.type==='password';i.type=g?'text':'password';b.textContent=g?'Gizle':'Göster'}});
  $('#tGiris').onclick=function(){$('#tGiris').classList.add('on');$('#tKayit').classList.remove('on');$('#fGiris').hidden=false;$('#fKayit').hidden=true;gMesaj('')};
  $('#tKayit').onclick=function(){$('#tKayit').classList.add('on');$('#tGiris').classList.remove('on');$('#fKayit').hidden=false;$('#fGiris').hidden=true;gMesaj('')};
  $('#fGiris').onsubmit=async function(e){e.preventDefault();gMesaj('');
    var b=$('button[type=submit]',this);b.disabled=true;
    var r=await sb.auth.signInWithPassword({email:$('#gE').value.trim(),password:$('#gP').value});
    b.disabled=false;
    if(r.error){gMesaj(authHata(r.error));return}
    boot();};
  $('#fKayit').onsubmit=async function(e){e.preventDefault();gMesaj('');
    var b=$('button[type=submit]',this);b.disabled=true;
    var r=await sb.auth.signUp({email:$('#kE').value.trim(),password:$('#kP').value});
    b.disabled=false;
    if(r.error){gMesaj(authHata(r.error));return}
    if(r.data&&r.data.session){boot();return}
    gMesaj('Hesap oluşturuldu. E-posta adresinize gelen onay bağlantısına tıkladıktan sonra giriş yapın.','ok');};
  $('#unuttum').onclick=async function(){
    var em=$('#gE').value.trim();if(!em){gMesaj('Önce e-posta adresinizi yazın.');return}
    var r=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});
    if(r.error){gMesaj(authHata(r.error));return}
    gMesaj('Şifre yenileme bağlantısı e-posta adresinize gönderildi.','ok');};
  $('#btnCikis').onclick=async function(){await sb.auth.signOut();S.firm=null;girisGoster()};
  $('#btnSifre').onclick=sifreModal;
}
function sifreModal(){
  modalAc('Şifreyi değiştir','<label for="yS">Yeni şifre (en az 8 karakter)</label><div class="pw"><input id="yS" type="password" minlength="8" autocomplete="new-password"><button type="button" class="goz">Göster</button></div>',
   {onSave:async function(){
     var v=$('#yS').value;if(v.length<8){modalHata('Şifre en az 8 karakter olmalı.');return false}
     var r=await sb.auth.updateUser({password:v});if(r.error)throw r.error;toast('Şifre değiştirildi');}});
  $$('.pw',dlgIc).forEach(function(w){var i=$('input',w),b=$('.goz',w);b.onclick=function(){var g=i.type==='password';i.type=g?'text':'password';b.textContent=g?'Gizle':'Göster'}});
}

/* ---------- açılış ---------- */
async function boot(){
  var s=await sb.auth.getSession();
  var ses=s&&s.data&&s.data.session;
  if(!ses){girisGoster();return}
  S.user=ses.user;
  $('#giris').hidden=true;$('#uygulama').hidden=false;
  $('#icerik').innerHTML='<div class="bos">Yükleniyor…</div>';
  try{
    await sb.rpc('rv_baglan');
    S.firms=await q(sb.from('rv_firmalar').select('*').order('ad'));
  }catch(e){$('#icerik').innerHTML='<div class="card"><div class="mesaj hata">'+esc(hataMetni(e))+'</div></div>';return}
  if(!S.firms.length){
    $('#firmaBaslik').textContent='—';
    $('#icerik').innerHTML='<div class="card"><h3>Bu hesap henüz bir salona bağlı değil</h3><p class="not" style="color:var(--muted)">Giriş yaptığınız e-posta ('+esc(S.user.email)+') bir salon yetkilisi tarafından davet edilmemiş. Salon yetkilisinden Ayarlar › Panele erişim bölümünden bu adresi eklemesini isteyin, sonra tekrar giriş yapın.</p></div>';
    return}
  var kayitli=null;try{kayitli=localStorage.getItem('rv_firma')}catch(e){}
  S.firm=S.firms.filter(function(f){return f.id===kayitli})[0]||S.firms[0];
  var sel=$('#firmaSec');
  if(S.firms.length>1){sel.hidden=false;sel.innerHTML=S.firms.map(function(f){return '<option value="'+f.id+'"'+(f.id===S.firm.id?' selected':'')+'>'+esc(f.ad)+'</option>'}).join('');
    sel.onchange=function(){S.firm=S.firms.filter(function(f){return f.id===sel.value})[0];try{localStorage.setItem('rv_firma',S.firm.id)}catch(e){}S.katSec=null;firmaYukle()}}
  else sel.hidden=true;
  await firmaYukle();
}
async function firmaYukle(){
  $('#firmaBaslik').textContent=S.firm.ad;
  try{await katPaketYukle()}catch(e){$('#icerik').innerHTML='<div class="card"><div class="mesaj hata">'+esc(hataMetni(e))+'</div></div>';return}
  await rozetYenile();
  route();
}
async function katPaketYukle(){
  var fid=S.firm.id;
  var r=await Promise.all([
    q(sb.from('rv_kategoriler').select('*').eq('firma_id',fid).order('sira')),
    q(sb.from('rv_paketler').select('*').eq('firma_id',fid).order('sira'))]);
  S.kat=r[0];S.paket=r[1];
}
async function rozetYenile(){
  try{
    var r=await sb.from('rv_randevular').select('id',{count:'exact',head:true}).eq('firma_id',S.firm.id).in('durum',['beklemede','odeme_bekliyor']);
    S.bekleyen=r.count||0;
  }catch(e){S.bekleyen=0}
  var rz=$('#rozetRand');rz.hidden=!S.bekleyen;rz.textContent=S.bekleyen;
}

/* ---------- yönlendirme ---------- */
function route(){
  if(!S.firm)return;
  var v=location.hash.replace('#','');
  if(VIEWS.indexOf(v)<0)v='randevular';
  S.view=v;
  $$('#sekmeler a').forEach(function(a){a.classList.toggle('on',a.dataset.v===v)});
  var f={randevular:vRand,hizmetler:vHiz,galeri:vGal,malzemeler:vMalz,ayarlar:vAyar}[v];
  Promise.resolve(f()).catch(function(e){$('#icerik').innerHTML='<div class="card"><div class="mesaj hata">'+esc(hataMetni(e))+'</div></div>'});
}
window.addEventListener('hashchange',route);

/* =====================================================================
   RANDEVULAR
   ===================================================================== */
var DURUM={beklemede:['Onay bekliyor','r-warn'],odeme_bekliyor:['Kapora bekleniyor','r-warn'],onaylandi:['Onaylandı','r-ok'],
  iptal:['İptal','r-bad'],tamamlandi:['Tamamlandı','r-gri'],gelmedi:['Gelmedi','r-bad']};
async function vRand(){
  S.rand=await q(sb.from('rv_randevular').select('*').eq('firma_id',S.firm.id).order('tarih',{ascending:false}).order('saat',{ascending:false}).limit(2000));
  var kopt='<option value="">Tüm türler</option>'+S.kat.map(function(k){return '<option value="'+k.id+'">'+esc(k.ad)+'</option>'}).join('');
  $('#icerik').innerHTML=
   '<div class="baslikSat"><h2>Randevular</h2><div class="aralik">'+
     '<button class="btn pri sm" id="rdEkle">+ Randevu ekle</button>'+
     '<button class="btn sm" id="rdXlsx">Excel indir</button><button class="btn sm" id="rdPdf">PDF indir</button></div></div>'+
   '<div class="ist" id="rdIst"></div>'+
   '<div class="filtre">'+
     '<div><label>Durum</label><select id="fDurum"><option value="">Tümü</option><option value="bekleyen">Onay bekleyen</option><option value="onaylandi">Onaylanan</option><option value="iptal">İptal</option><option value="tamamlandi">Tamamlanan</option><option value="gelmedi">Gelmedi</option></select></div>'+
     '<div><label>Tür</label><select id="fKat">'+kopt+'</select></div>'+
     '<div><label>Başlangıç</label><input type="date" id="fBas"></div>'+
     '<div><label>Bitiş</label><input type="date" id="fBit"></div>'+
     '<div><label>Ara</label><input id="fAra" placeholder="Ad, telefon, kod"></div></div>'+
   '<div id="rdListe"></div>';
  $('#fDurum').value=S.f.durum;$('#fKat').value=S.f.kat;$('#fBas').value=S.f.bas;$('#fBit').value=S.f.bit;$('#fAra').value=S.f.ara;
  [['fDurum','durum'],['fKat','kat'],['fBas','bas'],['fBit','bit'],['fAra','ara']].forEach(function(p){
    var el=$('#'+p[0]);el.oninput=el.onchange=function(){S.f[p[1]]=el.value;rdListele()}});
  $('#rdEkle').onclick=function(){rdEkleModal()};
  $('#rdXlsx').onclick=function(){excelIndir(rdSuz())};
  $('#rdPdf').onclick=function(){pdfIndir(rdSuz())};
  rdIstatistik();rdListele();
  var bk=S.rand.filter(function(r){return r.durum==='beklemede'||r.durum==='odeme_bekliyor'}).length;
  S.bekleyen=bk;S.sonBekleyen=bk;var rz=$('#rozetRand');rz.hidden=!bk;rz.textContent=bk;
}
function rdIstatistik(){
  var b=bugun(),hafta=new Date(Date.now()+7*864e5).toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'});
  var bek=S.rand.filter(function(r){return r.durum==='beklemede'||r.durum==='odeme_bekliyor'}).length;
  var bg=S.rand.filter(function(r){return r.tarih===b&&r.durum==='onaylandi'}).length;
  var hf=S.rand.filter(function(r){return r.tarih>=b&&r.tarih<=hafta&&r.durum==='onaylandi'}).length;
  $('#rdIst').innerHTML='<div><b>'+bek+'</b><span>Onay bekleyen</span></div><div><b>'+bg+'</b><span>Bugün</span></div><div><b>'+hf+'</b><span>Önümüzdeki 7 gün</span></div>';
}
function rdSuz(){
  var f=S.f,a=(f.ara||'').toLowerCase().trim();
  var l=S.rand.filter(function(r){
    if(f.durum==='bekleyen'){if(r.durum!=='beklemede'&&r.durum!=='odeme_bekliyor')return false}
    else if(f.durum&&r.durum!==f.durum)return false;
    if(f.kat&&r.kategori_id!==f.kat)return false;
    if(f.bas&&r.tarih<f.bas)return false;
    if(f.bit&&r.tarih>f.bit)return false;
    if(a&&(r.ad+' '+r.soyad+' '+r.telefon+' '+r.kod).toLowerCase().indexOf(a)<0)return false;
    return true;});
  var b=bugun();
  function grup(r){return (r.durum==='beklemede'||r.durum==='odeme_bekliyor')?0:(r.tarih>=b?1:2)}
  l.sort(function(x,y){var gx=grup(x),gy=grup(y);if(gx!==gy)return gx-gy;
    var kx=x.tarih+(x.saat||''),ky=y.tarih+(y.saat||'');return gx===2?(kx<ky?1:-1):(kx<ky?-1:1)});
  return l;
}
function kalemAd(r){return (r.kalemler||[]).map(function(k){return k.ad}).join(', ')}
function rdListele(){
  var l=rdSuz(),h=$('#rdListe');
  if(!l.length){h.innerHTML='<div class="card bos">Bu filtreye uyan randevu yok.</div>';return}
  h.innerHTML=l.map(function(r){
    var d=DURUM[r.durum]||[r.durum,'r-gri'];
    var yeni=(r.durum==='beklemede'||r.durum==='odeme_bekliyor');
    var tel=telDigits(r.telefon);
    var kap='';
    if(Number(r.kapora)>0)kap='<div class="rdAlt">Toplam '+TL(r.toplam)+' · Kapora '+TL(r.kapora)+' — <b>'+(r.kapora_odendi?'alındı':'bekleniyor')+'</b></div>';
    else if(Number(r.toplam)>0)kap='<div class="rdAlt">Toplam '+TL(r.toplam)+'</div>';
    var iade=(r.durum==='iptal'&&r.iade_durumu)?'<span class="rozet2 '+(r.iade_durumu==='iade_edilecek'?'r-warn':'r-gri')+'">'+({iade_edilecek:'İade bekliyor',iade_edildi:'İade edildi',iade_yok:'İade yok'}[r.iade_durumu])+'</span>':'';
    return '<div class="rd'+(yeni?' yeni':'')+'" data-id="'+r.id+'">'+
      '<div class="rdTarih"><b>'+dt(r.tarih).getDate()+'</b><span>'+dt(r.tarih).toLocaleDateString('tr-TR',{month:'short',weekday:'short'})+'</span><em>'+esc(r.saat||'—')+'</em></div>'+
      '<div><div class="rdAd"><span class="adS">'+esc(r.ad+' '+r.soyad)+'</span><a href="tel:+'+tel+'">'+esc(r.telefon)+'</a><a href="https://wa.me/'+tel+'" target="_blank" rel="noopener">WhatsApp</a></div>'+
      '<div class="rdAlt"><span class="rozet2 '+d[1]+'">'+d[0]+'</span>'+iade+esc(r.kategori_ad||'')+(kalemAd(r)?' · '+esc(kalemAd(r)):'')+'</div>'+kap+
      (r.musteri_notu?'<div class="rdKucuk">Müşteri notu: '+esc(r.musteri_notu)+'</div>':'')+
      '<div class="rdKucuk">Kod '+esc(r.kod)+' · '+zamanKisa(r.olusturma)+(r.kvkk_onay?' · KVKK onayı '+zamanKisa(r.kvkk_onay_tarihi):' · KVKK onayı yok (elle eklendi)')+'</div></div>'+
      '<div class="rdEylem">'+rdEylemler(r)+'</div></div>';
  }).join('');
  $$('[data-a]',h).forEach(function(b){b.onclick=function(){rdEylem(b.dataset.a,b.closest('.rd').dataset.id)}});
}
function rdEylemler(r){
  var b=function(a,t,c){return '<button class="btn sm '+(c||'')+'" data-a="'+a+'">'+t+'</button>'};
  var h='';
  if(r.durum==='odeme_bekliyor')h+=b('kapora','Kapora geldi, onayla','ok')+b('reddet','Reddet','bad');
  else if(r.durum==='beklemede')h+=b('onay','Onayla','ok')+b('reddet','Reddet','bad');
  else if(r.durum==='onaylandi')h+=b('tamam','Tamamlandı','ok')+b('gelmedi','Gelmedi','')+b('iptal','İptal et','bad');
  else if(r.durum==='iptal'&&r.iade_durumu==='iade_edilecek')h+=b('iade','İade edildi','ok');
  h+=b('detay','Detay','');
  return h;
}
async function rdGuncelle(id,alan,mesaj){
  await q(sb.from('rv_randevular').update(alan).eq('id',id));
  if(mesaj)toast(mesaj);
  await vRand();await rozetYenile();
}
async function rdEylem(a,id){
  var r=S.rand.filter(function(x){return x.id===id})[0];if(!r)return;
  var simdi=new Date().toISOString();
  try{
    if(a==='detay')return rdDetay(r);
    if(a==='kapora')return rdGuncelle(id,{kapora_odendi:true,kapora_onay_tarihi:simdi,durum:'onaylandi'},'Kapora onaylandı, randevu kesinleşti');
    if(a==='onay')return rdGuncelle(id,{durum:'onaylandi'},'Randevu onaylandı');
    if(a==='tamam')return rdGuncelle(id,{durum:'tamamlandi'},'Tamamlandı olarak işaretlendi');
    if(a==='gelmedi')return rdGuncelle(id,{durum:'gelmedi'},'Gelmedi olarak işaretlendi');
    if(a==='iade')return rdGuncelle(id,{iade_durumu:'iade_edildi'},'İade edildi olarak işaretlendi');
    if(a==='reddet'){
      var c=await sor(r.ad+' '+r.soyad+' için randevu reddedilecek. Emin misiniz?',{evet:'Reddet',tehlike:true});
      if(c!=='evet')return;
      return rdGuncelle(id,{durum:'iptal',iptal_nedeni:'Salon iptal etti',iptal_tarihi:simdi},'Randevu reddedildi');
    }
    if(a==='iptal'){
      var alan={durum:'iptal',iptal_nedeni:'Salon iptal etti',iptal_tarihi:simdi};
      if(r.kapora_odendi){
        var s=await sor('Bu randevu için kapora alınmıştı. Müşteriye iade edilecek mi?',{baslik:'Randevu iptal',evet:'Kapora iade edilecek',hayir:'İade edilmeyecek'});
        if(!s)return;
        alan.iade_durumu=s==='evet'?'iade_edilecek':'iade_yok';
      }else{
        var c2=await sor('Randevu iptal edilecek. Emin misiniz?',{evet:'İptal et',tehlike:true});
        if(c2!=='evet')return;
      }
      return rdGuncelle(id,alan,'Randevu iptal edildi');
    }
  }catch(e){toast(hataMetni(e))}
}
function rdDetay(r){
  var d=DURUM[r.durum]||[r.durum,'r-gri'];
  modalAc('Randevu '+r.kod,
   '<p><span class="rozet2 '+d[1]+'">'+d[0]+'</span> '+esc(r.ad+' '+r.soyad)+' · '+esc(r.telefon)+(r.email?' · '+esc(r.email):'')+'</p>'+
   '<p class="rdAlt">'+esc(r.kategori_ad||'')+(kalemAd(r)?' — '+esc(kalemAd(r)):'')+'</p>'+
   (r.musteri_notu?'<p class="rdAlt">Müşteri notu: '+esc(r.musteri_notu)+'</p>':'')+
   '<div class="sat2"><div><label for="dT">Tarih</label><input type="date" id="dT" value="'+esc(r.tarih)+'"></div><div><label for="dS">Saat</label><input type="time" id="dS" value="'+esc(r.saat||'')+'"></div></div>'+
   '<div class="sat2"><div><label for="dTop">Toplam (₺)</label><input type="number" id="dTop" min="0" step="0.01" value="'+esc(r.toplam)+'"></div><div><label for="dKap">Kapora (₺)</label><input type="number" id="dKap" min="0" step="0.01" value="'+esc(r.kapora)+'"></div></div>'+
   '<label><input type="checkbox" id="dOd"'+(r.kapora_odendi?' checked':'')+'> Kapora alındı</label>'+
   '<label for="dN">Salon notu (müşteri görmez)</label><textarea id="dN">'+esc(r.salon_notu||'')+'</textarea>'+
   '<p class="rdKucuk">Oluşturma: '+zamanKisa(r.olusturma)+'<br>KVKK onayı: '+(r.kvkk_onay?zamanKisa(r.kvkk_onay_tarihi):'yok')+'<br>Sözleşme onayı: '+(r.sozlesme_onay?zamanKisa(r.sozlesme_onay_tarihi):'yok')+
   (r.iptal_tarihi?'<br>İptal: '+zamanKisa(r.iptal_tarihi)+' — '+esc(r.iptal_nedeni||''):'')+'</p>',
   {onSave:async function(){
     var t=$('#dT').value;if(!t){modalHata('Tarih seçin.');return false}
     var od=$('#dOd').checked;
     var alan={tarih:t,saat:$('#dS').value||null,toplam:Number($('#dTop').value)||0,kapora:Number($('#dKap').value)||0,salon_notu:$('#dN').value.trim()||null,kapora_odendi:od};
     if(od&&!r.kapora_odendi)alan.kapora_onay_tarihi=new Date().toISOString();
     await q(sb.from('rv_randevular').update(alan).eq('id',r.id));
     toast('Kaydedildi');await vRand();}});
}
function rdEkleModal(){
  var kopt=S.kat.map(function(k){return '<option value="'+k.id+'">'+esc(k.ad)+'</option>'}).join('');
  modalAc('Randevu ekle (telefonla/yüz yüze)',
   '<label for="eK">Randevu türü</label><select id="eK">'+kopt+'</select>'+
   '<label>Hizmet / paket</label><div class="secKutu" id="eH"></div>'+
   '<div class="sat2"><div><label for="eA">Ad</label><input id="eA" required></div><div><label for="eSo">Soyad</label><input id="eSo" required></div></div>'+
   '<div class="sat2"><div><label for="eTel">Telefon</label><input id="eTel" type="tel" inputmode="tel"></div><div><label for="eEm">E-posta (isteğe bağlı)</label><input id="eEm" type="email"></div></div>'+
   '<div class="sat2"><div><label for="eT">Tarih</label><input type="date" id="eT" value="'+bugun()+'"></div><div><label for="eS">Saat</label><input type="time" id="eS"></div></div>'+
   '<label for="eN">Not</label><textarea id="eN"></textarea>'+
   '<label><input type="checkbox" id="eOnay" checked> Randevuyu doğrudan onaylı kaydet</label>'+
   '<label><input type="checkbox" id="eKo"> Kapora alındı</label>'+
   '<p class="ipucu">Elle eklenen randevularda müşterinin KVKK onayı sistemden alınmaz; gerekirse yazılı onayını ayrıca alın.</p>',
   {onSave:async function(){
     var ad=$('#eA').value.trim(),so=$('#eSo').value.trim(),tel=$('#eTel').value.trim();
     if(!ad||!so||!tel){modalHata('Ad, soyad ve telefon zorunludur.');return false}
     if(!$('#eT').value){modalHata('Tarih seçin.');return false}
     var k=S.kat.filter(function(x){return x.id===$('#eK').value})[0];
     var secili=$$('#eH input:checked').map(function(i){return S.paket.filter(function(p){return p.id===i.value})[0]}).filter(Boolean);
     var toplam=0,kal=secili.map(function(p){var e=efektif(p);var f=e.guncel==null?0:e.guncel;toplam+=f;return {id:p.id,ad:p.ad,fiyat:e.guncel}});
     var kap=(k.kapora_var&&toplam>0)?Math.round(toplam*S.firm.kapora_yuzde)/100:0;
     await q(sb.from('rv_randevular').insert({kod:uid(),firma_id:S.firm.id,kategori_id:k.id,kategori_ad:k.ad,kalemler:kal,ad:ad,soyad:so,telefon:tel,
       email:$('#eEm').value.trim()||null,tarih:$('#eT').value,saat:$('#eS').value||null,musteri_notu:$('#eN').value.trim()||null,toplam:toplam,kapora:kap,
       durum:$('#eOnay').checked?'onaylandi':'beklemede',kapora_odendi:kap>0&&$('#eKo').checked,
       kapora_onay_tarihi:(kap>0&&$('#eKo').checked)?new Date().toISOString():null,kvkk_onay:false,sozlesme_onay:false}));
     toast('Randevu eklendi');await vRand();await rozetYenile();}});
  function hizmetler(){
    var kid=$('#eK').value;
    var l=S.paket.filter(function(p){return p.kategori_id===kid&&p.aktif});
    $('#eH').innerHTML=l.length?l.map(function(p){return '<label><input type="checkbox" value="'+p.id+'"> '+esc(p.ad)+(p.fiyat!=null&&Number(p.fiyat)>0?' — '+TL(efektif(p).guncel):'')+'</label>'}).join(''):'<span class="ipucu">Bu türde hizmet tanımlı değil; sadece tarih ve kişi bilgisi kaydedilir.</span>';
  }
  $('#eK').onchange=hizmetler;hizmetler();
}

/* ---------- Excel / PDF ---------- */
function rdSatir(r){
  return {no:r.kod,olus:zamanKisa(r.olusturma),tur:r.kategori_ad||'',hizmet:kalemAd(r),ad:r.ad,soyad:r.soyad,tel:r.telefon,mail:r.email||'',
    tarih:tarihKisa(r.tarih),saat:r.saat||'',toplam:Number(r.toplam)||0,kapora:Number(r.kapora)||0,
    kdurum:Number(r.kapora)>0?(r.kapora_odendi?'Alındı':'Bekleniyor'):'—',durum:(DURUM[r.durum]||[r.durum])[0],
    iade:r.iade_durumu?({iade_edilecek:'İade bekliyor',iade_edildi:'İade edildi',iade_yok:'İade yok'}[r.iade_durumu]):'',
    kvkk:r.kvkk_onay?zamanKisa(r.kvkk_onay_tarihi):'Yok',not:r.musteri_notu||''};
}
function excelIndir(l){
  if(!l.length){toast('İndirilecek randevu yok');return}
  var bas=['Randevu No','Oluşturma','Tür','Hizmet / Paket','Ad','Soyad','Telefon','E-posta','Tarih','Saat','Toplam (₺)','Kapora (₺)','Kapora Durumu','Durum','İade','KVKK Onay Tarihi','Müşteri Notu'];
  var aoa=[bas].concat(l.map(function(r){var x=rdSatir(r);return [x.no,x.olus,x.tur,x.hizmet,x.ad,x.soyad,x.tel,x.mail,x.tarih,x.saat,x.toplam,x.kapora,x.kdurum,x.durum,x.iade,x.kvkk,x.not]}));
  var ws=XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols']=[12,17,22,34,14,14,16,24,12,8,12,12,14,16,14,20,30].map(function(w){return {wch:w}});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Randevular');
  XLSX.writeFile(wb,'randevu-listesi-'+bugun()+'.xlsx');
  toast('Excel dosyası indirildi');
}
function pdfIndir(l){
  if(!l.length){toast('İndirilecek randevu yok');return}
  var J=window.jspdf.jsPDF;var doc=new J({orientation:'landscape',unit:'pt',format:'a4'});
  doc.addFileToVFS('dj.ttf',window.RV_FONT.n);doc.addFont('dj.ttf','dj','normal');
  doc.addFileToVFS('djb.ttf',window.RV_FONT.b);doc.addFont('djb.ttf','dj','bold');
  doc.setFont('dj','bold');doc.setFontSize(15);doc.text(S.firm.ad+' — Randevu Listesi',40,42);
  doc.setFont('dj','normal');doc.setFontSize(9);
  doc.text('Oluşturma: '+zamanKisa(new Date().toISOString())+'   ·   Toplam '+l.length+' randevu',40,58);
  doc.autoTable({startY:70,margin:{left:40,right:40,bottom:40},
    head:[['No','Tarih','Saat','Ad Soyad','Telefon','Tür / Hizmet','Toplam','Kapora','Durum']],
    body:l.map(function(r){var x=rdSatir(r);return [x.no,x.tarih,x.saat,x.ad+' '+x.soyad,x.tel,x.tur+(x.hizmet?' — '+x.hizmet:''),x.toplam?TL(x.toplam):'',x.kapora?TL(x.kapora)+' ('+x.kdurum+')':'',x.durum]}),
    styles:{font:'dj',fontSize:8,cellPadding:4,overflow:'linebreak'},
    headStyles:{font:'dj',fontStyle:'bold',fillColor:[122,46,77],textColor:255},
    alternateRowStyles:{fillColor:[250,245,247]},
    columnStyles:{0:{cellWidth:58},1:{cellWidth:58},2:{cellWidth:34},5:{cellWidth:190}},
    didDrawPage:function(){doc.setFontSize(7.5);doc.setTextColor(120);doc.text('Bu liste kişisel veri içerir. KVKK kapsamında yetkisiz kişilerle paylaşmayın.',40,doc.internal.pageSize.getHeight()-20);doc.setTextColor(0)}});
  doc.save('randevu-listesi-'+bugun()+'.pdf');
  toast('PDF dosyası indirildi');
}

/* =====================================================================
   HİZMETLER (kategori + paket / seçenek)
   ===================================================================== */
async function vHiz(){
  await katPaketYukle();
  if(!S.kat.length){$('#icerik').innerHTML='<div class="card bos">Bu salon için randevu türü tanımlı değil.</div>';return}
  if(!S.katSec||!S.kat.filter(function(k){return k.id===S.katSec}).length)S.katSec=S.kat[0].id;
  var k=S.kat.filter(function(x){return x.id===S.katSec})[0];
  var tabs=S.kat.map(function(x){return '<button data-k="'+x.id+'" class="'+(x.id===S.katSec?'on':'')+'">'+esc(x.ad)+(x.aktif?'':' (kapalı)')+'</button>'}).join('');
  var liste=S.paket.filter(function(p){return p.kategori_id===k.id});
  var secenek=liste.filter(function(p){return p.tur==='secenek'}),paket=liste.filter(function(p){return p.tur!=='secenek'});
  var html='<div class="baslikSat"><h2>Hizmetler</h2></div><div class="mesaj bilgi">Kartları sol üstteki <b>Tut ve taşı</b> düğmesinden tutup istediğiniz yere (başka gruba da) sürükleyin. Salonunuzda olmayan hizmetleri kartın altındaki <b>Sil</b> düğmesiyle (ya da grup başlığındaki <b>Grubu sil</b> ile) kaldırın; fotoğrafı, adı ve fiyatı <b>Düzenle</b> ile değiştirin. İndirim için kartın altındaki <b>Kampanya</b> düğmesine basıp kampanya fiyatını ve tarih aralığını girin. Bir randevu türünü tamamen gizlemek için aşağıdaki <b>Müşterilere açık</b> kutusunun işaretini kaldırın.</div><div class="alt-sekme">'+tabs+'</div>'+
   '<div class="card"><h3>'+esc(k.ad)+'</h3>'+
   '<label for="kAd">Başlık</label><input id="kAd" value="'+esc(k.ad)+'">'+
   '<label for="kAc">Açıklama (müşteri randevu sayfasında görür)</label><textarea id="kAc">'+esc(k.aciklama||'')+'</textarea>'+
   '<label><input type="checkbox" id="kKap"'+(k.kapora_var?' checked':'')+'> Bu randevu türünde kapora alınsın (%'+S.firm.kapora_yuzde+')</label>'+
   '<label><input type="checkbox" id="kAkt"'+(k.aktif?' checked':'')+'> Müşterilere açık</label>'+
   '<div style="margin-top:14px"><button class="btn pri sm" id="kKaydet">Kaydet</button></div></div>';
  if(k.kod==='gelinlik')html+=blokHtml('Gelinlik seçenekleri','Müşteri randevu alırken denemek istediği ürünleri buradan seçer (özel dikim, kaftan, abiye gibi).',secenek,'secenek')+blokHtml('Paketler','Birden fazla ürünü ve hizmeti içeren hazır paketler.',paket,'paket');
  else html+=blokHtml(k.kod==='guzellik'?'Hizmetler ve paketler':'Seçenekler','Fotoğraf, fiyat ve özellik ekleyip kaldırabilirsiniz. İndirim yapmak için kartın altındaki Kampanya düğmesini kullanın.',liste,'paket',k.kod==='guzellik');
  $('#icerik').innerHTML=html;
  $$('.alt-sekme button').forEach(function(b){b.onclick=function(){S.katSec=b.dataset.k;vHiz()}});
  $('#kKaydet').onclick=async function(){
    try{await q(sb.from('rv_kategoriler').update({ad:$('#kAd').value.trim()||k.ad,aciklama:$('#kAc').value.trim()||null,kapora_var:$('#kKap').checked,aktif:$('#kAkt').checked}).eq('id',k.id));toast('Kaydedildi');vHiz()}catch(e){toast(hataMetni(e))}};
  $$('[data-yeni]').forEach(function(b){b.onclick=function(){paketModal(null,b.dataset.yeni,k,b.dataset.grup)}});
  $$('[data-gsil]').forEach(function(b){b.onclick=function(){grupSil(k,b.dataset.gsil)}});
  $$('[data-tut]').forEach(function(h){h.onpointerdown=function(e){surukle(e,h.closest('.pk'))}});
  if(S.vurgu){var vid=S.vurgu;S.vurgu=null;var el=document.querySelector('.pk[data-id="'+vid+'"]');
    if(el){el.scrollIntoView({block:'center'});el.classList.add('vurgu');setTimeout(function(){el.classList.remove('vurgu')},3000)}}
  $$('.pk').forEach(function(c){
    var id=c.dataset.id;
    $$('[data-pa]',c).forEach(function(b){b.onclick=function(){paketEylem(b.dataset.pa,id,k)}});
  });
}
function kartHtml(p,tur){
  var oz=(p.ozellikler||[]).map(function(o){return '<span class="chip">'+esc(o)+'</span>'}).join('');
  var kd=kampDurum(p);
  return '<div class="pk'+(p.aktif?'':' pasif')+'" data-id="'+p.id+'" data-tur="'+tur+'"><div class="pkFoto">'+(p.foto_url?'<img src="'+esc(p.foto_url)+'" alt="">':'Fotoğraf yok')+'<button type="button" class="tut" data-tut aria-label="Sürükleyerek taşı">⠿ Tut ve taşı</button></div>'+
    '<div class="pkGov"><div class="pkAd">'+esc(p.ad)+(p.aktif?'':' <span class="rozet2 r-gri">Kapalı</span>')+'</div>'+
    (p.sure_dk?'<div class="rdKucuk">'+p.sure_dk+' dk</div>':'')+fiyatHtml(p)+
    (p.aciklama?'<div class="rdKucuk" style="margin-top:5px">'+esc(p.aciklama)+'</div>':'')+(oz?'<div class="chipler">'+oz+'</div>':'')+'</div>'+
    '<div class="pkEylem"><button class="btn sm" data-pa="duzenle">Düzenle</button><button class="btn sm kampBtn'+(kd?' var':'')+'" data-pa="kamp">'+(kd?'Kampanya ✎':'Kampanya')+'</button>'+
    '<button class="btn sm" data-pa="akt">'+(p.aktif?'Kapat':'Aç')+'</button><button class="btn sm bad" data-pa="sil">Sil</button></div></div>';
}
function blokHtml(baslik,ipucu,liste,tur,grupla){
  var ic;
  if(grupla){
    var adlar=[],map={};
    liste.forEach(function(p){var g=p.grup||'Diğer';if(!map[g]){map[g]=[];adlar.push(g)}map[g].push(p)});
    ic=adlar.map(function(g){
      return '<div class="grupBlok" data-grup="'+esc(g)+'"><div class="grupBas"><h4>'+esc(g)+' <span>'+map[g].length+' hizmet</span></h4>'+
        '<div><button class="btn sm" data-yeni="'+tur+'" data-grup="'+esc(g)+'">+ Bu gruba ekle</button> <button class="btn sm bad" data-gsil="'+esc(g)+'">Grubu sil</button></div></div>'+
        '<div class="izgara">'+map[g].map(function(p){return kartHtml(p,tur)}).join('')+'</div></div>';
    }).join('')+'<div class="izgara" style="margin-top:16px"><button class="ekleKart" data-yeni="'+tur+'">+ Yeni hizmet / yeni grup ekle</button></div>';
  }else{
    ic='<div class="izgara">'+liste.map(function(p){return kartHtml(p,tur)}).join('')+'<button class="ekleKart" data-yeni="'+tur+'">+ Yeni ekle</button></div>';
  }
  return '<div class="bolum"><h3>'+esc(baslik)+'</h3><p class="not" style="color:var(--muted);margin:0 0 10px">'+esc(ipucu)+'</p>'+ic+'</div>';
}
function surukle(e,kart){
  if(e.button!==undefined&&e.button!==0)return;
  e.preventDefault();
  var kap=kart.closest('.bolum'),rect=kart.getBoundingClientRect(),h=e.currentTarget;
  var dx=e.clientX-rect.left,dy=e.clientY-rect.top;
  var hay=kart.cloneNode(true);hay.classList.add('hayalet');hay.style.width=rect.width+'px';hay.style.left=rect.left+'px';hay.style.top=rect.top+'px';
  document.body.appendChild(hay);kart.classList.add('surukleniyor');document.body.classList.add('suruk');
  var son=null;
  function hareket(ev){
    hay.style.left=(ev.clientX-dx)+'px';hay.style.top=(ev.clientY-dy)+'px';
    if(ev.clientY<80)window.scrollBy(0,-18);else if(ev.clientY>window.innerHeight-80)window.scrollBy(0,18);
    hay.style.visibility='hidden';var el=document.elementFromPoint(ev.clientX,ev.clientY);hay.style.visibility='';
    if(!el)return;
    var hedef=el.closest('.pk');
    if(hedef&&hedef!==kart&&kap.contains(hedef)){
      var r=hedef.getBoundingClientRect(),dar=window.innerWidth<700;
      var once=dar?(ev.clientY<r.top+r.height/2):(ev.clientX<r.left+r.width/2);
      hedef.parentNode.insertBefore(kart,once?hedef:hedef.nextSibling);
    }else{
      var blok=el.closest('.grupBlok')||el.closest('.grupBas');
      if(blok){blok=blok.closest('.grupBlok');var iz=blok&&blok.querySelector('.izgara');if(iz&&kap.contains(iz)&&kart.parentNode!==iz)iz.appendChild(kart)}
    }
  }
  async function birak(ev){
    document.removeEventListener('pointermove',hareket);document.removeEventListener('pointerup',birak);document.removeEventListener('pointercancel',birak);
    hay.remove();kart.classList.remove('surukleniyor');document.body.classList.remove('suruk');
    var kartlar=$$('.pk',kap),degisen=[];
    kartlar.forEach(function(c,n){
      var p=S.paket.filter(function(x){return x.id===c.dataset.id})[0];if(!p)return;
      var blok=c.closest('.grupBlok'),alan={};
      if(p.sira!==(n+1)*10)alan.sira=(n+1)*10;
      if(blok&&(p.grup||'')!==blok.dataset.grup&&!(blok.dataset.grup==='Diğer'&&!p.grup))alan.grup=blok.dataset.grup;
      if(Object.keys(alan).length)degisen.push([p.id,alan]);
    });
    if(!degisen.length){return}
    try{
      await Promise.all(degisen.map(function(d){return q(sb.from('rv_paketler').update(d[1]).eq('id',d[0]))}));
      var p0=S.paket.filter(function(x){return x.id===kart.dataset.id})[0],b0=kart.closest('.grupBlok');
      S.vurgu=kart.dataset.id;toast((p0?p0.ad:'Kart')+' taşındı'+(b0?' → '+b0.dataset.grup:''));
    }catch(x){toast(hataMetni(x))}
    vHiz();
  }
  document.addEventListener('pointermove',hareket);document.addEventListener('pointerup',birak);document.addEventListener('pointercancel',birak);
}
async function grupSil(k,g){
  var l=S.paket.filter(function(p){return p.kategori_id===k.id&&(p.grup||'Diğer')===g});
  var c=await sor('"'+g+'" grubundaki '+l.length+' hizmetin hepsi silinecek. Bu işlem geri alınamaz.',{evet:'Grubu sil',tehlike:true,baslik:'Grup silinsin mi?'});
  if(c!=='evet')return;
  try{
    await Promise.all(l.map(function(p){return q(sb.from('rv_paketler').delete().eq('id',p.id))}));
    await Promise.all(l.map(function(p){return dosyaSil(p.foto_url)}));
    toast('Grup silindi');vHiz();
  }catch(e){toast(hataMetni(e))}
}
function kampModal(p){
  var fiyatYok=(p.fiyat==null||Number(p.fiyat)<=0);
  var var_=p.kamp_fiyat!=null;
  modalAc('Kampanya: '+p.ad,
   (fiyatYok?'<label for="kNF">Normal fiyat (₺)</label><input id="kNF" type="number" min="1" step="0.01" inputmode="decimal" placeholder="Hizmetin her zamanki fiyatı"><p class="ipucu">Bu hizmetin fiyatı henüz girilmemiş. Buraya yazdığınız fiyat hizmetin normal fiyatı olarak kaydedilir.</p>':
     '<p class="ipucu" style="margin-top:0">Normal fiyat: <b>'+TL(p.fiyat)+'</b>.</p>')+
   '<p class="ipucu" style="margin-top:0">Seçtiğiniz tarih aralığında müşteri sitesinde normal fiyatın üstü çizili görünür, yanında kampanya fiyatı yazar. Bitiş tarihinden sonra kendiliğinden normal fiyata döner.</p>'+
   '<label for="kF">Kampanya fiyatı (₺)</label><input id="kF" type="number" min="0" step="0.01" inputmode="decimal" value="'+(var_?esc(p.kamp_fiyat):'')+'">'+
   '<div class="sat2"><div><label for="kB">Başlangıç tarihi</label><input type="date" id="kB" value="'+esc(p.kamp_bas||bugun())+'"></div>'+
   '<div><label for="kBt">Bitiş tarihi</label><input type="date" id="kBt" value="'+esc(p.kamp_bit||'')+'"></div></div>'+
   (var_?'<label style="margin-top:10px"><input type="checkbox" id="kKaldir"> Bu hizmetin kampanyasını kaldır</label>':''),
   {kaydetAd:'Kampanyayı kaydet',onSave:async function(){
     if(var_&&$('#kKaldir')&&$('#kKaldir').checked){await q(sb.from('rv_paketler').update({kamp_fiyat:null,kamp_bas:null,kamp_bit:null}).eq('id',p.id));toast('Kampanya kaldırıldı');S.vurgu=p.id;await vHiz();return}
     var normal=p.fiyat;
     if(fiyatYok){var nv=$('#kNF').value;if(nv===''||isNaN(Number(nv))||Number(nv)<=0){modalHata('Önce normal fiyatı yazın.');return false}normal=Number(nv)}
     var fv=$('#kF').value,b=$('#kB').value,bt=$('#kBt').value;
     if(fv===''||isNaN(Number(fv))||Number(fv)<0){modalHata('Kampanya fiyatını yazın.');return false}
     if(Number(fv)>=Number(normal)){modalHata('Kampanya fiyatı normal fiyattan ('+TL(normal)+') düşük olmalı.');return false}
     if(!b||!bt){modalHata('Başlangıç ve bitiş tarihini seçin.');return false}
     if(bt<b){modalHata('Bitiş tarihi başlangıçtan önce olamaz.');return false}
     var alan={kamp_fiyat:Number(fv),kamp_bas:b,kamp_bit:bt};if(fiyatYok)alan.fiyat=normal;
     await q(sb.from('rv_paketler').update(alan).eq('id',p.id));
     toast('Kampanya kaydedildi');S.vurgu=p.id;await vHiz();}});
}
async function paketEylem(a,id,k){
  var p=S.paket.filter(function(x){return x.id===id})[0];if(!p)return;
  try{
    if(a==='duzenle')return paketModal(p,p.tur,k);
    if(a==='kamp')return kampModal(p);
    if(a==='akt'){await q(sb.from('rv_paketler').update({aktif:!p.aktif}).eq('id',id));S.vurgu=id;toast(p.ad+(p.aktif?' kapatıldı (müşteri görmez)':' açıldı'));return vHiz()}
    if(a==='sil'){
      var c=await sor('"'+p.ad+'" silinecek. Bu işlem geri alınamaz.',{evet:'Sil',tehlike:true,baslik:'Silinsin mi?'});
      if(c!=='evet')return;
      await q(sb.from('rv_paketler').delete().eq('id',id));await dosyaSil(p.foto_url);toast('Silindi');return vHiz();
    }
    if(a==='yukari'||a==='asagi'){
      var grup=S.paket.filter(function(x){return x.kategori_id===p.kategori_id&&(x.tur==='secenek')===(p.tur==='secenek')&&(x.grup||'')===(p.grup||'')}).sort(function(x,y){return x.sira-y.sira});
      var i=grup.findIndex(function(x){return x.id===id}),j=a==='yukari'?i-1:i+1;
      if(j<0||j>=grup.length){toast(a==='yukari'?'Bu zaten grubun en üstünde.':'Bu zaten grubun en altında.');return}
      var tmp=grup[i];grup[i]=grup[j];grup[j]=tmp;
      await Promise.all(grup.map(function(x,n){return q(sb.from('rv_paketler').update({sira:(n+1)*10}).eq('id',x.id))}));
      S.vurgu=id;toast(p.ad+' bir sıra '+(a==='yukari'?'yukarı':'aşağı')+' taşındı ('+(j+1)+'/'+grup.length+')');
      return vHiz();
    }
  }catch(e){toast(hataMetni(e))}
}
function chipEditor(kapsayici,liste){
  var h=$(kapsayici);
  function ciz(){
    h.innerHTML='<div class="chipler" style="margin:0 0 8px">'+liste.map(function(o,i){return '<span class="chip">'+esc(o)+'<button type="button" data-sil="'+i+'" aria-label="Kaldır">×</button></span>'}).join('')+'</div>'+
      '<div class="ekleSatir"><input id="ozGir" placeholder="Örn: 1 gün kuaför hizmeti" maxlength="80"><button type="button" class="btn" id="ozEkle">Ekle</button></div>';
    $$('[data-sil]',h).forEach(function(b){b.onclick=function(){liste.splice(Number(b.dataset.sil),1);ciz()}});
    var ekle=function(){var v=$('#ozGir').value.trim();if(!v)return;liste.push(v);ciz();$('#ozGir').focus()};
    $('#ozEkle').onclick=ekle;$('#ozGir').onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();ekle()}};
  }
  ciz();
}
function fotoAlani(onizId,mevcut){
  return '<label for="pFoto">Fotoğraf</label><input type="file" id="pFoto" accept="image/*">'+
    '<div id="'+onizId+'">'+(mevcut?'<img class="onizle" src="'+esc(mevcut)+'" alt=""><label style="margin-top:8px"><input type="checkbox" id="fKaldir"> Fotoğrafı kaldır</label>':'')+'</div>'+
    '<p class="ipucu">Fotoğraf otomatik küçültülür; telefondan da yükleyebilirsiniz.</p>';
}
function fotoOnizle(onizId){
  $('#pFoto').onchange=function(){
    var f=this.files[0];if(!f)return;
    $('#'+onizId).innerHTML='<img class="onizle" alt="">';$('#'+onizId+' img').src=URL.createObjectURL(f);
  };
}
function paketModal(p,tur,k,grupOn){
  var oz=(p&&p.ozellikler?p.ozellikler.slice():[]);
  var tt=tur==='secenek'?'seçenek':(k.kod==='guzellik'?'hizmet / paket':'paket');
  modalAc((p?'Düzenle':'Yeni '+tt),
   '<label for="pAd">Ad</label><input id="pAd" maxlength="120" value="'+esc(p?p.ad:'')+'">'+
   (k.kod==='guzellik'?'<div class="sat2"><div><label for="pGrup">Grup (kategori)</label><input id="pGrup" maxlength="60" list="grupListe" placeholder="Örn: Saç" value="'+esc(p?(p.grup||''):(grupOn||''))+'"><datalist id="grupListe">'+
     S.paket.filter(function(x){return x.kategori_id===k.id&&x.grup}).map(function(x){return x.grup}).filter(function(v,i,a){return a.indexOf(v)===i}).map(function(g){return '<option value="'+esc(g)+'">'}).join('')+'</datalist></div>'+
     '<div><label for="pSure">Süre (dakika)</label><input id="pSure" type="number" min="5" step="5" inputmode="numeric" value="'+(p&&p.sure_dk?esc(p.sure_dk):'')+'"></div></div>':'')+
   '<label for="pAc">Açıklama</label><textarea id="pAc" maxlength="1500">'+esc(p?p.aciklama||'':'')+'</textarea>'+
   '<p class="ipucu" id="pAcIp"></p>'+
   '<label>Özellikler</label><div id="ozAlan"></div>'+
   '<label for="pFiyat">Fiyat (₺)</label><input id="pFiyat" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Boş: fiyat gösterilmez · 0: Ücretsiz" value="'+(p&&p.fiyat!=null?esc(p.fiyat):'')+'">'+
   '<p class="ipucu">İndirim yapmak için fiyatı değiştirmeyin; kartın altındaki Kampanya düğmesinden tarih aralıklı kampanya oluşturun. Eski fiyat üstü çizili görünür.</p>'+
   fotoAlani('pOn',p&&p.foto_url)+
   '<label><input type="checkbox" id="pAkt"'+((!p||p.aktif)?' checked':'')+'> Müşterilere açık</label>',
   {onSave:async function(){
     var ad=$('#pAd').value.trim();if(!ad){modalHata('Ad yazın.');return false}
     var fv=$('#pFiyat').value;var fiyat=fv===''?null:Number(fv);
     if(fiyat!=null&&(isNaN(fiyat)||fiyat<0)){modalHata('Fiyat geçersiz.');return false}
     var alan={ad:ad,aciklama:$('#pAc').value.trim()||null,ozellikler:oz,fiyat:fiyat,aktif:$('#pAkt').checked};
     if(k.kod==='guzellik'){alan.grup=$('#pGrup').value.trim()||null;var sv=$('#pSure').value;alan.sure_dk=sv===''?null:Math.round(Number(sv))}
     if(p&&p.kamp_fiyat!=null&&fiyat!=null&&Number(p.kamp_fiyat)>=fiyat){modalHata('Bu hizmetin kampanya fiyatı ('+TL(p.kamp_fiyat)+') yeni fiyattan düşük olmalı. Önce Kampanya düğmesinden kampanyayı güncelleyin ya da kaldırın.');return false}
     var dosya=$('#pFoto').files[0],eski=p&&p.foto_url;
     if(dosya){alan.foto_url=await dosyaYukle(dosya,'paket')}
     else if($('#fKaldir')&&$('#fKaldir').checked)alan.foto_url=null;
     if(p){await q(sb.from('rv_paketler').update(alan).eq('id',p.id));if(eski&&alan.foto_url!==undefined&&alan.foto_url!==eski)await dosyaSil(eski)}
     else{
       var mx=S.paket.filter(function(x){return x.kategori_id===k.id&&(x.tur==='secenek')===(tur==='secenek')}).reduce(function(m,x){return Math.max(m,x.sira||0)},0);
       alan.firma_id=S.firm.id;alan.kategori_id=k.id;alan.tur=tur;alan.sira=mx+10;
       await q(sb.from('rv_paketler').insert(alan));
     }
     toast('Kaydedildi');if(p)S.vurgu=p.id;await vHiz();}});
  chipEditor('#ozAlan',oz);fotoOnizle('pOn');
  (function(){var ta=$('#pAc'),ip=$('#pAcIp');if(!ta||!ip)return;
    function say(){var n=ta.value.length;ip.textContent='Müşteri kartında ilk satırlar özet görünür, tamamı "Detay" düğmesiyle açılır. Önce kısa ve net yazın. ('+n+' / 1500 karakter)';ip.style.color=n>1200?'#B83227':''}
    ta.addEventListener('input',say);say()})();
}

/* =====================================================================
   GALERİ (makyaj fotoğraf / video)
   ===================================================================== */
async function vGal(){
  var l=await q(sb.from('rv_galeri').select('*').eq('firma_id',S.firm.id).order('sira',{ascending:false}).order('olusturma',{ascending:false}));
  var lim=S.firm.video_limit_mb||25;
  $('#icerik').innerHTML='<div class="baslikSat"><h2>Galeri</h2></div>'+
   '<div class="card"><p style="margin:0 0 10px">Makyaj ve çalışma fotoğraflarını yükleyin. Video yüklemek isteğe bağlıdır (en fazla '+lim+' MB).</p>'+
   '<input type="file" id="gDosya" accept="image/*,video/*" multiple><div id="gDurum" class="ipucu"></div><div class="ilerle" id="gIl" hidden><i></i></div></div>'+
   '<div class="bolum"><div class="gal">'+(l.map(function(g){
     return '<div class="gl" data-id="'+g.id+'"><div class="m">'+(g.tur==='video'?'<video src="'+esc(g.url)+'" preload="metadata" controls muted playsinline></video>':'<img src="'+esc(g.url)+'" alt="" loading="lazy">')+'</div>'+
       '<div class="b"><span>'+esc(g.baslik||(g.tur==='video'?'Video':'Fotoğraf'))+'</span><button class="btn sm" data-ga="baslik">Başlık</button><button class="btn sm bad" data-ga="sil">Sil</button></div></div>'}).join('')||'<div class="card bos" style="grid-column:1/-1">Henüz görsel yok.</div>')+'</div></div>';
  $('#gDosya').onchange=async function(){
    var fl=Array.prototype.slice.call(this.files);if(!fl.length)return;
    var ok=0,hata=[];
    $('#gIl').hidden=false;
    for(var i=0;i<fl.length;i++){
      var f=fl[i];$('#gDurum').textContent='Yükleniyor '+(i+1)+' / '+fl.length+'…';$('#gIl i').style.width=Math.round(i/fl.length*100)+'%';
      var video=/^video\//.test(f.type);
      if(!video&&!/^image\//.test(f.type)){hata.push(f.name+': desteklenmeyen dosya');continue}
      if(video&&f.size>lim*1048576){hata.push(f.name+': video '+lim+' MB sınırını aşıyor');continue}
      try{var url=await dosyaYukle(f,video?'video':'foto');
        await q(sb.from('rv_galeri').insert({firma_id:S.firm.id,tur:video?'video':'foto',url:url,sira:Date.now()%1000000000}));ok++}
      catch(e){hata.push(f.name+': '+hataMetni(e))}
    }
    $('#gIl i').style.width='100%';
    toast(ok+' dosya yüklendi'+(hata.length?', '+hata.length+' hata':''));
    if(hata.length)alertKutu(hata);
    vGal();};
  $$('.gl [data-ga]').forEach(function(b){b.onclick=async function(){
    var id=b.closest('.gl').dataset.id,g=l.filter(function(x){return x.id===id})[0];
    try{
      if(b.dataset.ga==='sil'){var c=await sor('Bu '+(g.tur==='video'?'video':'fotoğraf')+' silinecek.',{evet:'Sil',tehlike:true,baslik:'Silinsin mi?'});if(c!=='evet')return;
        await q(sb.from('rv_galeri').delete().eq('id',id));await dosyaSil(g.url);toast('Silindi');return vGal()}
      modalAc('Başlık','<label for="gB">Başlık</label><input id="gB" maxlength="100" value="'+esc(g.baslik||'')+'">',
        {onSave:async function(){await q(sb.from('rv_galeri').update({baslik:$('#gB').value.trim()||null}).eq('id',id));toast('Kaydedildi');vGal()}});
    }catch(e){toast(hataMetni(e))}};});
}
function alertKutu(liste){modalAc('Yüklenemeyen dosyalar','<ul>'+liste.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>',{kaydet:false,vazgecAd:'Tamam'})}

/* =====================================================================
   MALZEMELER (kuaför: kullandığımız ürünler)
   ===================================================================== */
async function vMalz(){
  var l=await q(sb.from('rv_malzemeler').select('*').eq('firma_id',S.firm.id).order('sira'));
  $('#icerik').innerHTML='<div class="baslikSat"><h2>Kullandığımız malzemeler</h2><button class="btn pri sm" id="mYeni">+ Malzeme ekle</button></div>'+
   '<p class="not" style="color:var(--muted);margin:0 0 12px">Kuaför ve güzellik hizmetlerinde kullandığınız marka ve ürünleri fotoğraflarıyla sergileyin.</p>'+
   '<div class="izgara">'+(l.map(function(m){
     return '<div class="pk" data-id="'+m.id+'"><div class="pkFoto">'+(m.foto_url?'<img src="'+esc(m.foto_url)+'" alt="">':'Fotoğraf yok')+'</div><div class="pkGov"><div class="pkAd">'+esc(m.marka||m.ad)+'</div>'+(m.marka?'<div class="rdAlt">'+esc(m.ad)+'</div>':'')+'</div>'+
       '<div class="pkEylem"><button class="btn sm" data-ma="duzenle">Düzenle</button><button class="btn sm" data-ma="yukari">↑</button><button class="btn sm" data-ma="asagi">↓</button><button class="btn sm bad" data-ma="sil">Sil</button></div></div>'}).join('')||'<div class="card bos" style="grid-column:1/-1">Henüz malzeme eklenmedi.</div>')+'</div>';
  $('#mYeni').onclick=function(){malzModal(null,l)};
  $$('[data-ma]').forEach(function(b){b.onclick=async function(){
    var id=b.closest('.pk').dataset.id,m=l.filter(function(x){return x.id===id})[0];
    try{
      if(b.dataset.ma==='duzenle')return malzModal(m,l);
      if(b.dataset.ma==='sil'){var c=await sor('"'+(m.marka||m.ad)+'" silinecek.',{evet:'Sil',tehlike:true,baslik:'Silinsin mi?'});if(c!=='evet')return;
        await q(sb.from('rv_malzemeler').delete().eq('id',id));await dosyaSil(m.foto_url);toast('Silindi');return vMalz()}
      var i=l.findIndex(function(x){return x.id===id}),j=b.dataset.ma==='yukari'?i-1:i+1;if(j<0||j>=l.length)return;
      var t=l[i];l[i]=l[j];l[j]=t;
      await Promise.all(l.map(function(x,n){return q(sb.from('rv_malzemeler').update({sira:(n+1)*10}).eq('id',x.id))}));vMalz();
    }catch(e){toast(hataMetni(e))}};});
}
function malzModal(m,l){
  modalAc(m?'Malzemeyi düzenle':'Malzeme ekle',
   '<label for="mMarka">Marka</label><input id="mMarka" maxlength="80" placeholder="Örn: L\'Oréal Professionnel" value="'+esc(m?m.marka||'':'')+'">'+
   '<label for="mAd">Ürün adı</label><input id="mAd" maxlength="120" placeholder="Örn: Saç boyası, fön spreyi" value="'+esc(m?m.ad:'')+'">'+fotoAlani('mOn',m&&m.foto_url),
   {onSave:async function(){
     var ad=$('#mAd').value.trim(),marka=$('#mMarka').value.trim();
     if(!ad&&!marka){modalHata('Marka veya ürün adı yazın.');return false}
     var alan={marka:marka||null,ad:ad||marka};
     var dosya=$('#pFoto').files[0],eski=m&&m.foto_url;
     if(dosya)alan.foto_url=await dosyaYukle(dosya,'malzeme');else if($('#fKaldir')&&$('#fKaldir').checked)alan.foto_url=null;
     if(m){await q(sb.from('rv_malzemeler').update(alan).eq('id',m.id));if(eski&&alan.foto_url!==undefined&&alan.foto_url!==eski)await dosyaSil(eski)}
     else{alan.firma_id=S.firm.id;alan.sira=(l.length+1)*10;await q(sb.from('rv_malzemeler').insert(alan))}
     toast('Kaydedildi');await vMalz();}});
  fotoOnizle('mOn');
}

/* =====================================================================
   AYARLAR
   ===================================================================== */
function saatSec(id,v){var o='';for(var m=360;m<=1410;m+=30){var t=('0'+Math.floor(m/60)).slice(-2)+':'+('0'+m%60).slice(-2);o+='<option value="'+t+'"'+(t===v?' selected':'')+'>'+t+'</option>'}return '<select id="'+id+'">'+o+'</select>'}
function calismaKart(f){
  var c=f.calisma||{},kap=c.kapali||[],gun=[[1,'Pazartesi'],[2,'Salı'],[3,'Çarşamba'],[4,'Perşembe'],[5,'Cuma'],[6,'Cumartesi'],[0,'Pazar']];
  return '<div class="card"><h3>Çalışma saatleri</h3>'+
   '<p class="not" style="color:var(--muted);margin:0 0 4px">Müşterinin randevu sayfasında görünen saatler buna göre oluşur. Dolu saatler otomatik gizlenir.</p>'+
   '<div class="sat2"><div><label for="cBas">Açılış saati</label>'+saatSec('cBas',c.bas||'09:00')+'</div><div><label for="cBit">Son randevu saati</label>'+saatSec('cBit',c.bit||'19:30')+'</div></div>'+
   '<label>Kapalı günler</label><div class="gunSec">'+gun.map(function(g){return '<label style="display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0;font-weight:500"><input type="checkbox" class="cGun" value="'+g[0]+'"'+(kap.indexOf(g[0])>=0?' checked':'')+'> '+g[1]+'</label>'}).join('')+'</div>'+
   '<label for="cKap">Aynı saate en fazla kaç randevu alınabilir?</label><input id="cKap" type="number" min="1" max="20" value="'+esc(c.kapasite||1)+'">'+
   '<p class="ipucu">Örnek: 1 yazarsanız, bir saate randevu alınınca o saat sitede kapanır.</p></div>';
}
async function vAyar(){
  var f=S.firm;
  var dav=await q(sb.from('rv_davetler').select('*').eq('firma_id',f.id).order('email'));
  $('#icerik').innerHTML='<div class="baslikSat"><h2>Ayarlar</h2></div>'+
   '<div class="card"><h3>Salon bilgileri</h3>'+
   '<label>Salon logosu <span class="ipucu">(müşteri randevu sayfasında görünür)</span></label><div class="logoOn"><div class="kutuLogo" id="lgOn">'+(f.logo_url?'<img src="'+esc(f.logo_url)+'" alt="">':'Logo yok')+'</div><div><input type="file" id="lgDosya" accept="image/*">'+(f.logo_url?'<label style="margin-top:8px"><input type="checkbox" id="lgKaldir"> Logoyu kaldır</label>':'')+'</div></div>'+
   '<label for="aAd">Salon adı</label><input id="aAd" value="'+esc(f.ad)+'">'+
   '<div class="sat2"><div><label for="aTel">Telefon</label><input id="aTel" type="tel" value="'+esc(f.telefon||'')+'"></div><div><label for="aIg">Instagram</label><input id="aIg" placeholder="kullaniciadi" value="'+esc(f.instagram||'')+'"></div></div>'+
   '<label for="aAdr">Adres</label><textarea id="aAdr" style="min-height:70px">'+esc(f.adres||'')+'</textarea>'+
   '<label for="aYet">Yetkili adı soyadı (sözleşmede görünür)</label><input id="aYet" value="'+esc(f.yetkili_adi||'')+'"></div>'+
   (('calisma' in f)?calismaKart(f):'')+
   '<div class="card"><h3>Kapora ve ödeme</h3>'+
   '<p class="not" style="color:var(--muted);margin:0 0 4px">Müşteri kaporayı bu hesaba havale/EFT ile yatırır. Para doğrudan sizin hesabınıza gider.</p>'+
   '<div class="sat2"><div><label for="aBan">Banka</label><input id="aBan" value="'+esc(f.banka||'')+'"></div><div><label for="aHs">Hesap sahibi</label><input id="aHs" value="'+esc(f.hesap_sahibi||'')+'"></div></div>'+
   '<label for="aIban">IBAN</label><input id="aIban" placeholder="TR00 0000 0000 0000 0000 0000 00" value="'+esc(fmtIban(f.iban))+'">'+
   '<label for="aKy">Kapora oranı (%)</label><input id="aKy" type="number" min="0" max="100" value="'+esc(f.kapora_yuzde)+'"></div>'+
   '<div class="card"><h3>İptal kuralı</h3>'+
   '<div class="sat2"><div><label for="aIs">Randevudan en geç kaç saat önce iptal edilebilir?</label><input id="aIs" type="number" min="0" value="'+esc(f.iptal_saat)+'"></div>'+
   '<div><label for="aIk">Süresi içinde iptalde kapora</label><select id="aIk"><option value="iade">İade edilir</option><option value="iade_yok">İade edilmez</option></select></div></div>'+
   '<label for="aIa">Müşteriye gösterilecek iade açıklaması</label><textarea id="aIa" style="min-height:70px">'+esc(f.iade_aciklama||'')+'</textarea>'+
   '<p class="ipucu">Süre geçtikten sonra müşteri randevuyu kendisi iptal edemez; sizi arar.</p></div>'+
   '<div class="card"><h3>Metinler</h3>'+
   '<label for="aAlt">Randevu sayfasının alt yazısı</label><textarea id="aAlt" style="min-height:70px">'+esc(f.alt_yazi||'')+'</textarea>'+
   '<label for="aKv">KVKK aydınlatma metni</label><textarea id="aKv" style="min-height:220px">'+esc(f.kvkk_metni||'')+'</textarea>'+
   '<label for="aSz">Mesafeli hizmet sözleşmesi</label><textarea id="aSz" style="min-height:220px">'+esc(f.sozlesme_metni||'')+'</textarea>'+
   '<p class="ipucu">Şu alanlar otomatik doldurulur: {FIRMA} {YETKILI} {ADRES} {TELEFON} {KAPORA} {IPTAL_SAAT} {IADE}. Metinler taslaktır; yayına almadan önce hukuki kontrolden geçirin.</p></div>'+
   '<div style="margin:16px 0"><button class="btn pri" id="aKaydet">Ayarları kaydet</button></div>'+
   '<div class="card"><h3>Panele erişim</h3><p class="not" style="color:var(--muted);margin:0 0 10px">Bu e-posta adresleriyle kayıt olan veya giriş yapan kişiler paneli kullanabilir.</p>'+
   '<div class="liste2" id="davL">'+dav.map(function(d){return '<div class="satir"><span>'+esc(d.email)+'</span><button class="btn sm bad" data-d="'+esc(d.email)+'">Kaldır</button></div>'}).join('')+'</div>'+
   '<div class="ekleSatir" style="margin-top:10px"><input id="dEm" type="email" placeholder="yeni@eposta.com"><button class="btn" id="dEkle">Ekle</button></div></div>'+
   '<div class="card"><h3>Randevu bağlantı kodu</h3><p style="margin:0"><b>'+esc(f.slug)+'</b></p>'+(f.lisans_bitis?'<p class="ipucu">Lisans bitiş tarihi: '+tarihKisa(f.lisans_bitis)+'</p>':'')+'</div>';
  $('#aIk').value=f.iade_kurali;
  $('#lgDosya').onchange=function(){var d=this.files[0];if(d){var u=URL.createObjectURL(d);$('#lgOn').innerHTML='<img src="'+u+'" alt="">'}};
  $('#aKaydet').onclick=async function(){
    var iban=$('#aIban').value.replace(/\s+/g,'').toUpperCase();
    if(iban&&!/^TR\d{24}$/.test(iban)){toast('IBAN geçersiz: TR ile başlayan 26 karakter olmalı');return}
    var ky=Number($('#aKy').value);if(isNaN(ky)||ky<0||ky>100){toast('Kapora oranı 0-100 arasında olmalı');return}
    var ad=$('#aAd').value.trim();if(!ad){toast('Salon adı boş olamaz');return}
    var alan={ad:ad,telefon:$('#aTel').value.trim()||null,instagram:$('#aIg').value.trim().replace(/^@/,'')||null,adres:$('#aAdr').value.trim()||null,yetkili_adi:$('#aYet').value.trim()||null,
      banka:$('#aBan').value.trim()||null,hesap_sahibi:$('#aHs').value.trim()||null,iban:iban||null,kapora_yuzde:ky,
      iptal_saat:Math.max(0,parseInt($('#aIs').value,10)||0),iade_kurali:$('#aIk').value,iade_aciklama:$('#aIa').value.trim()||null,
      alt_yazi:$('#aAlt').value.trim()||null,kvkk_metni:$('#aKv').value.trim()||null,sozlesme_metni:$('#aSz').value.trim()||null};
    if($('#cBas')){
      var cb=$('#cBas').value,ck=$('#cBit').value;
      if(cb>=ck){toast('Son randevu saati, açılış saatinden sonra olmalı');return}
      alan.calisma={bas:cb,bit:ck,kapali:$$('.cGun').filter(function(x){return x.checked}).map(function(x){return +x.value}),kapasite:Math.min(20,Math.max(1,parseInt($('#cKap').value,10)||1))};
    }
    try{
      var lg=$('#lgDosya').files[0],eskiLg=f.logo_url;
      if(lg){alan.logo_url=await dosyaYukle(lg,'logo')}else if($('#lgKaldir')&&$('#lgKaldir').checked)alan.logo_url=null;
      var r=await q(sb.from('rv_firmalar').update(alan).eq('id',f.id).select());
      if(eskiLg&&alan.logo_url!==undefined&&alan.logo_url!==eskiLg)await dosyaSil(eskiLg);
      Object.assign(S.firm,alan);$('#firmaBaslik').textContent=S.firm.ad;toast('Ayarlar kaydedildi')}catch(e){toast(hataMetni(e))}};
  $('#dEkle').onclick=async function(){
    var em=$('#dEm').value.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){toast('Geçerli bir e-posta yazın');return}
    try{await q(sb.from('rv_davetler').insert({firma_id:f.id,email:em}));toast('Eklendi');vAyar()}catch(e){toast(hataMetni(e))}};
  $$('[data-d]').forEach(function(b){b.onclick=async function(){
    var em=b.dataset.d;
    if(em.toLowerCase()===(S.user.email||'').toLowerCase()){toast('Kendi erişiminizi kaldıramazsınız');return}
    var c=await sor(em+' adresinin panele erişimi kaldırılacak.',{evet:'Kaldır',tehlike:true});if(c!=='evet')return;
    try{await q(sb.rpc('rv_yonetici_cikar',{p_firma:f.id,p_email:em}));toast('Kaldırıldı');vAyar()}catch(e){toast(hataMetni(e))}};});
}

/* ---------- yeni randevu kontrolü ---------- */
setInterval(async function(){
  if(!S.firm||document.hidden||$('#uygulama').hidden)return;
  var onceki=S.bekleyen;await rozetYenile();
  if(S.bekleyen>onceki){toast('Yeni randevu talebi geldi');if(S.view==='randevular'&&!dlg.open)vRand()}
},60000);

/* ---------- başlat ---------- */
sb.auth.onAuthStateChange(function(ev){if(ev==='PASSWORD_RECOVERY'){boot().then(function(){sifreModal()})}});
girisKur();
boot();
})();
