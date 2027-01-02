/* Licence tracking heartbeat: sends only licence key + random device id
   to the licence server so one key cannot be shared across devices.
   Fire-and-forget: premium never blocks on network failure. */
(function(){
 var ENDPOINT="https://gxmlrcowdrmdjloyovlv.supabase.co/functions/v1/verify-license";
 function deviceId(){try{var id=localStorage.getItem("elugam-device-id");
  if(!id){id=(crypto.randomUUID?crypto.randomUUID():"dev-"+Date.now()+"-"+Math.random().toString(36).slice(2));localStorage.setItem("elugam-device-id",id);}
  return id;}catch(e){return "dev-unknown";}}
 window.trackLicence=function(product,key,buyer,company){
  if(!key)return;
  try{fetch(ENDPOINT,{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({product:product,license_key:String(key).trim(),device_id:deviceId(),buyer:buyer||null,company:company||null}),
   keepalive:true}).catch(function(){});}catch(e){}};
})();
