/* Template Builder 2.0 (T1a) - the card engine.
   One design (JSON, millimetres) -> one SVG. Used by template_builder_v2.html now; the Print page, PDFs and
   proposals will use the same file later. (T1c.3: the old v1 builder and renderer were removed.)
   Colours: "@c1" = the school's colour 1, "@c1+20" lighter, "@c1-20" darker, "@c2!" darkened until it reads on white,
   "@mix:c2:c3:.5" a blend, "lin:angle:a:b" / "rad:a:b" gradients, "pat:dots:colour:opacity".
   Empty data: a row or text whose value is empty keeps its space (blank, like v1). Only a field the school
   does not have at all is left out. Nothing moves up by itself. */
(function(){
"use strict";
/* ===================== data ===================== */
const MEAN={name:"Name",class_section:"Class-Section",sr_no:"S.No.",father_name:"Father's name",mother_name:"Mother's name",dob:"Date of birth",phone:"Mobile",address:"Address",transport:"Transport",blood_group:"Blood group",student_id:"Student ID",designation:"Designation",department:"Department",staff_id:"Employee ID"};
/* which meanings each card type offers (a school's other fields are offered too, as "f_<field>") */
const MEANINGS={student:["name","class_section","sr_no","student_id","father_name","mother_name","dob","phone","address","transport","blood_group"],
  staff:["name","designation","department","staff_id","father_name","dob","phone","address","blood_group"]};
const SYN={father_name:["father's name","father name","f.name","father","father's/husband's name","husband's name","father/husband name"],designation:["designation","post"],department:["department","dept","subject"],staff_id:["employee id","emp id","emp. id","staff id","employee no"],mother_name:["mother's name","mother name","m.name","mother"],dob:["dob","date of birth","d.o.b."],phone:["mobile no","mobile","phone","contact","contact no","phone no","mobile number","phone number"],address:["address"],sr_no:["s.no.","s.no","sr no","s.r. no"],transport:["transport","bus"],blood_group:["blood group","blood"],name:["name","student name"],class_section:["class","section"],student_id:["student id"]};
const SAMPLE_SCHOOLS=[
 {id:"SUN",name:"SUNRISE PUBLIC SCHOOL",short:"SPS",addr:"Station Road, Tanda, Ambedkar Nagar",tel:"98892 36485, 98393 43741",c1:"#f26a1b",c2:"#2f9e44",c3:"#7a1d1d",session:"2027-28",sign:true,mail:"info@sunrisepublic.in",web:"www.sunrisepublic.in",
  fields:["Name","Class","Section","S.No.","Father's Name","Mother's Name","DOB","Mobile No","Address"]},
 {id:"KBC",name:"K.B.C PUBLIC SCHOOL",short:"KBC",addr:"Asopur, Tanda, A.N. 224190",tel:"94525 25550, 98390 60646",c1:"#1b3a8c",c2:"#f7b500",c3:"#d62828",session:"2027-28",sign:true,mail:"kbcpublicschool@gmail.com",web:"",
  fields:["Name","Class","Section","Father Name","DOB","Phone","Address","Transport"]},
 {id:"NOOR",name:"NOOR ACADEMY",short:"NA",addr:"Mubarakpur, Tanda, U.P. 224190",tel:"78606 42502",c1:"#0b7a4b",c2:"#e03131",c3:"#1d3f8f",session:"2027-28",sign:false,
  fields:["Name","Class","Father's Name","DOB","Contact","Address","Blood Group"]}];
const SAMPLES=[
 {k:"Typical",name:"Aarav Sharma",class:"5",section:"A",sr_no:"2197",student_id:"30248",father_name:"Rajesh Kumar Sharma",mother_name:"Sunita Sharma",dob:"14/03/2016",phone:"9876543210",address:"12, Gandhi Nagar, Tanda, Ambedkar Nagar",transport:"Yes",blood_group:"B+",photo:1},
 {k:"Longest name",name:"Venkata Satya Sai Lakshmi Narasimha Raju",class:"LKG",section:"B",sr_no:"2260",student_id:"30250",father_name:"Shri Venkata Ramana Murthy Subrahmanyam",mother_name:"Lakshmi Devi",dob:"25/10/2020",phone:"9838397345",address:"House 1234, Gali No. 7, Near Shiv Mandir, Shastri Nagar Extension, Ambedkar Nagar",transport:"No",blood_group:"O+",photo:2},
 {k:"Mother missing",name:"Zulfa Rameen",class:"10",section:"C",sr_no:"2261",student_id:"30251",father_name:"Ashaab Ahmad",mother_name:"",dob:"",phone:"8400274515",address:"Mushan, Tanda",transport:"Yes",blood_group:"",photo:3},
 {k:"No photo",name:"Om",class:"Nursery",section:"",sr_no:"2262",student_id:"30252",father_name:"Mohan Lal",mother_name:"Rekha",dob:"01/11/2021",phone:"9919595363",address:"Eidgah Road, Tanda",transport:"No",blood_group:"A+",photo:0}];
const normF=f=>String(f).toLowerCase().replace(/[^a-z0-9]+/g,"");
/* the words for a meaning: our name for it, or (for "f_house") the school's own field name */
function meanLabel(m,s){if(MEAN[m])return MEAN[m];const f=/^f_/.test(m)&&s&&s.fields?s.fields.find(x=>"f_"+normF(x)===m):null;return f||String(m).replace(/^f_/,"")}
/* the school's own field for a meaning: its saved matching first, then the usual names; "f_house" = the school's "House" field */
const SAMPLES_STAFF=[
 {k:"Typical",name:"Sunita Verma",designation:"Teacher",department:"Science",staff_id:"EMP-104",father_name:"Ram Prasad Verma",dob:"12/05/1985",phone:"9876500012",address:"45, Civil Lines, Tanda, Ambedkar Nagar",blood_group:"B+",photo:3},
 {k:"Longest name",name:"Venkata Lakshmi Narasimha Subramanyam",designation:"Physical Education Teacher",department:"Sports and Physical Education",staff_id:"EMP-118",father_name:"Shri Venkata Ramana Murthy Subrahmanyam",dob:"01/01/1979",phone:"9838397345",address:"House 1234, Gali No. 7, Near Shiv Mandir, Shastri Nagar Extension, Ambedkar Nagar",blood_group:"O+",photo:2},
 {k:"Details missing",name:"Rakesh",designation:"Driver",department:"",staff_id:"EMP-131",father_name:"",dob:"",phone:"8400274515",address:"Mushan, Tanda",blood_group:"",photo:0}];
const GUESS={father_name:[["father"],["fath"],["fname"],["f","name"],["guardian"],["dad"]],mother_name:[["mother"],["moth"],["mname"],["m","name"]],
  phone:[["mobile"],["mob"],["phone"],["ph"],["contact"],["cell"],["whatsapp"]],dob:[["dob"],["birth"],["born"],["dateofbirth"]],
  address:[["address"],["addr"],["add"],["residence"],["village"]],blood_group:[["blood"],["bg"],["b","group"]],transport:[["transport"],["bus"],["van"],["route"]],
  sr_no:[["sno"],["srno"],["serial"],["sr"],["scholar"],["admission"],["adm"]],designation:[["designation"],["desig"],["post"]],
  department:[["department"],["dept"],["subject"]],staff_id:[["employee"],["emp"],["staff","id"],["staffid"]]};
/* guessField(fields, meaning, taken) -> one of the school's fields that probably means this, or null. Only a guess: the page shows it as one to confirm. */
function guessField(fields,mean,taken){const pats=GUESS[mean];if(!pats||!fields)return null;
  const tok=f=>String(f).toLowerCase().replace(/'s\b/g,"").split(/[^a-z0-9]+/).filter(Boolean);
  for(const pat of pats)for(const f of fields){if(taken&&taken.has(f))continue;const t=tok(f),joined=t.join("");
    if(pat.length===1?(t.includes(pat[0])||(pat[0].length>3&&joined.includes(pat[0]))):pat.every(p=>t.includes(p)))return f}
  return null}
function fieldFor(school,mean){if(!school||!school.fields)return null;
  if(school.map&&Object.prototype.hasOwnProperty.call(school.map,mean)){const m=school.map[mean];return m?school.fields.find(f=>f.toLowerCase()===String(m).toLowerCase())||null:null}
  if(/^f_/.test(mean))return school.fields.find(f=>"f_"+normF(f)===mean)||null;const list=SYN[mean]||[mean];if(mean==="class_section")return school.fields.find(f=>/^class$/i.test(f))||null;if(mean==="student_id")return "Student ID";const hit=school.fields.find(f=>list.includes(f.toLowerCase()))||null;if(!hit&&mean==="staff_id")return "Employee ID";return hit}
function val(school,st,mean){
  if(mean==="class_section"){const c=fieldFor(school,"class_section");if(!c)return"";const s=school.fields.some(f=>/^section$/i.test(f))?st.section:"";return s?`${st.class}-${s}`:st.class}
  if(!fieldFor(school,mean))return null;return st[mean]||""}

/* ===================== colour helpers: brand colours and their shades ===================== */
function hex2rgb(h){h=h.replace("#","");if(h.length===3)h=h.split("").map(c=>c+c).join("");return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))}
function rgb2hex(r){return"#"+r.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0")).join("")}
function shade(h,p){const c=hex2rgb(h);return rgb2hex(c.map(v=>p>=0?v+(255-v)*p/100:v*(1+p/100)))}
function mix(a,b,t){const x=hex2rgb(a),y=hex2rgb(b);return rgb2hex(x.map((v,i)=>v+(y[i]-v)*t))}
/* "@c1", "@c1+30" (lighter), "@c1-25" (darker), "@mix:c2:c3:.5", or a fixed hex */
function lum(h){return hex2rgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
function readable(h){let p=0,c=h;while(1.05/(lum(c)+.05)<3.6&&p>-80){p-=5;c=shade(h,p)}return c}
function col(c,s){if(c&&c.endsWith("!"))return readable(col(c.slice(0,-1),s));if(!c||c[0]!=="@")return c;if(c.startsWith("@mix:")){const[,a,b,t]=c.split(":");return mix(s[a],s[b],+t)}const m=/^@(c\d)([+-]\d+)?$/.exec(c);if(!m)return"#000";const base=s[m[1]];return m[2]?shade(base,+m[2]):base}


/* ===================== checking a design (same rules as the server, Code.gs d2Validate) ===================== */
const FONT_BASE=["Arimo","Oswald","Poppins","Tinos","Noto Sans Devanagari","Plus Jakarta Sans"];   // on every page's own font link (unchanged)
/* I2a: more fonts, each loaded only for a design that uses it. FONT_SPEC = the Google Fonts css2 family spec (the 6 old ones exactly as the pages ask
   for them, so old designs draw exactly as before); FONT_LIKE = the common font it stands in for (shown in the font list). */
const FONT_SPEC={"Arimo":"Arimo:wght@400;700","Oswald":"Oswald:wght@500;600;700","Poppins":"Poppins:wght@400;500;600;700","Tinos":"Tinos:ital,wght@1,700",
  "Noto Sans Devanagari":"Noto+Sans+Devanagari:wght@400;600","Plus Jakarta Sans":"Plus+Jakarta+Sans:wght@400;500;600;700",
  "Carlito":"Carlito:ital,wght@0,400;0,700;1,400;1,700","Caladea":"Caladea:ital,wght@0,400;0,700;1,400;1,700","Cousine":"Cousine:ital,wght@0,400;0,700;1,400;1,700",
  "Anton":"Anton","Bebas Neue":"Bebas+Neue","Questrial":"Questrial","Jost":"Jost:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700",
  "Big Shoulders Stencil":"Big+Shoulders+Stencil:wght@400;600;700","Great Vibes":"Great+Vibes","Dancing Script":"Dancing+Script:wght@400;700",
  "Libre Baskerville":"Libre+Baskerville:ital,wght@0,400;0,700;1,400","EB Garamond":"EB+Garamond:ital,wght@0,400;0,600;0,700;1,400",
  "Bree Serif":"Bree+Serif","Roboto Slab":"Roboto+Slab:wght@400;500;700","Hind":"Hind:wght@400;500;600;700","Tiro Devanagari Hindi":"Tiro+Devanagari+Hindi:ital@0;1",
  "Noto Nastaliq Urdu":"Noto+Nastaliq+Urdu:wght@400;700","Noto Naskh Arabic":"Noto+Naskh+Arabic:wght@400;700"};
const FONT_LIKE={"Arimo":"Arial","Tinos":"Times New Roman","Carlito":"Calibri","Caladea":"Cambria","Cousine":"Courier New","Anton":"Impact","Bebas Neue":"condensed capitals",
  "Questrial":"Century Gothic","Jost":"Futura / Product Sans","Big Shoulders Stencil":"Stencil","Great Vibes":"script","Dancing Script":"Monotype Corsiva",
  "Libre Baskerville":"Bookman / Georgia","EB Garamond":"Garamond","Bree Serif":"Cooper Black","Roboto Slab":"Rockwell","Hind":"Hindi","Tiro Devanagari Hindi":"Hindi (book)",
  "Noto Sans Devanagari":"Hindi","Noto Nastaliq Urdu":"Urdu","Noto Naskh Arabic":"Arabic / Urdu"};
const FONT_GROUPS=[["Everyday",["Arimo","Poppins","Plus Jakarta Sans","Jost","Questrial","Carlito"]],["Headings",["Oswald","Anton","Bebas Neue","Big Shoulders Stencil","Bree Serif","Roboto Slab"]],
  ["Classic",["Tinos","Caladea","Libre Baskerville","EB Garamond","Cousine"]],["Script",["Dancing Script","Great Vibes"]],["Hindi / Urdu",["Noto Sans Devanagari","Hind","Tiro Devanagari Hindi","Noto Nastaliq Urdu","Noto Naskh Arabic"]]];
const FONTS=Object.keys(FONT_SPEC);
// I2b: which writing each font has (l Latin, d Devanagari / Hindi, a Arabic / Urdu); other letters would be drawn by another font
const FONT_SCRIPTS={"Poppins":"ld","Noto Sans Devanagari":"ld","Hind":"ld","Tiro Devanagari Hindi":"ld","Noto Nastaliq Urdu":"la","Noto Naskh Arabic":"la"};
const SCRIPT_TEST={l:"Ab",d:"कख",a:"اب"},SCRIPT_NAME={d:"Hindi",a:"Urdu / Arabic"};
function textScripts(t){t=String(t||"");const r=[];if(/[\u0900-\u097F]/.test(t))r.push("d");if(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(t))r.push("a");return r}
// the writings in t that the font doesn't have (names), e.g. ["Hindi"] for Hindi typed in Anton
function fontLacks(font,t){const has=FONT_SCRIPTS[font]||"l";return textScripts(t).filter(c=>!has.includes(c)).map(c=>SCRIPT_NAME[c])}
const TYPES=["rect","ellipse","path","line","rays","burst","splash","icon","logo","qr","sign","photo","text","rows","shape","image"];
const NUM_KEYS=["skew","vw","vh","rot","x","y","w","h","r","cx","cy","rx","ry","x1","y1","x2","y2","sw","n","ri","seed","s","size","stretch","outline","ls","fit","fitMin","labelW","lines","maxH","op","ring","weight","shadow","dots","strokeW","shadowDist","shadowAngle","shadowBlur","shadowOp"];
const COLOR_KEYS=["fill","color","outlineColor","ringColor","labelColor","valueColor","badge","bullet","stroke","shadowColor"];
const BOOL_KEYS=["bg","evenOdd","clipEO","upper","hang","hideEmpty","italic","locked","hidden","labelBold","valueBold","ring2","dashed","flipX","flipY","repeat","noPrint","qrFull"];
const TEXT_KEYS=["name","text","prefix","label","qrNote"];
const ENUMS={align:["l","c","r"],layout:["colon","column","inline","above"],style:["plain","icon","bar"],sep:["none","dotted"],shape:["rect","rounded","circle","oval","arch","hex","oct","shield","seal","scallop"],form:["triangle","rtri","diamond","pentagon","hexagon","star","arrow","chevron","ribbon","banner","seal","wave","wave2","swoosh","arc","diag","corner","frame","tab","leaf","plus"],imgFit:["fill","fit","stretch"],emptyId:["print","noprint"],qrHold:["auto","school","student","id","custom"],kind:["father_name","mother_name","dob","phone","address","transport","blood_group"]};
const MEANING_RE=/^[a-z][a-z0-9_]{0,39}$/,BIND_RE=/^(brand:(name|addr|tel|session|short)|[a-z][a-z0-9_]{0,39})$/;
const C_RE="(#[0-9a-fA-F]{3,8}|@c[1-3]([+-][0-9]{1,3})?!?|@mix:c[1-3]:c[1-3]:[0-9.]{1,5})";
/* I2a: gradients with 2-8 colours: "mlin:angle:colour~pos:colour~pos…", "mrad:cx:cy:r:colour~pos…" (pos 0-100; cx cy r as parts of the box). No @mix inside (":" splits) */
const CS_RE="(#[0-9a-fA-F]{3,8}|@c[1-3]([+-][0-9]{1,3})?!?)~[0-9]{1,3}(\\.[0-9]{1,2})?",NF_RE="([0-9](\\.[0-9]{1,3})?|\\.[0-9]{1,3})";
const COLOR_RE=new RegExp("^("+C_RE+"|lin:-?[0-9]{1,3}:"+C_RE+":"+C_RE+"|rad:"+C_RE+":"+C_RE+"|mlin:-?[0-9]{1,3}(:"+CS_RE+"){2,8}|mrad:"+NF_RE+":"+NF_RE+":"+NF_RE+"(:"+CS_RE+"){2,8}|pat:(dots|stripes|lines|grid|checks|waves|guilloche):"+C_RE+":[0-9.]{1,4})$");
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function checkObj(o){
  if(!o||typeof o!=="object"||Array.isArray(o))return"not an object";
  if(!TYPES.includes(o.type))return"unknown type "+String(o.type).slice(0,20);
  if(typeof o.id!=="string"||!/^[A-Za-z0-9_-]{1,60}$/.test(o.id))return"bad id";
  for(const k in o){if(!has(o,k)||k==="type"||k==="id")continue;const v=o[k];
    if(NUM_KEYS.includes(k)){if(typeof v!=="number"||!isFinite(v)||Math.abs(v)>100000)return k+" must be a number";continue}
    if(COLOR_KEYS.includes(k)){if(typeof v!=="string"||!(v===""||COLOR_RE.test(v)))return k+" is not a colour";continue}
    if(BOOL_KEYS.includes(k)){if(typeof v!=="boolean")return k+" must be true or false";continue}
    if(TEXT_KEYS.includes(k)){if(typeof v!=="string"||v.length>300)return k+" must be text (300 characters at most)";continue}
    if(has(ENUMS,k)){if(!ENUMS[k].includes(v))return k+" has an unknown value";continue}
    if(k==="font"||k==="labelFont"){if(!FONTS.includes(v))return"unknown font "+String(v).slice(0,30);continue}
    if(k==="d"||k==="clipD"){if(typeof v!=="string"||v.length>20000||!/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+\-eE]*$/.test(v))return"bad curve data";continue}
    if(k==="bind"){if(typeof v!=="string"||!BIND_RE.test(v))return"unknown data field";continue}
    if(k==="showIf"){if(typeof v!=="string"||!MEANING_RE.test(v))return"unknown data field";continue}
    if(k==="g"){if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,40}$/.test(v))return"bad group";continue}
    if(k==="src"){if(typeof v!=="string"||!SRC_RE.test(v))return"pictures must be uploaded here";continue}
    if(k==="rows"){if(!Array.isArray(v)||v.length>30)return"rows must be a list (30 at most)";if(v.some(r=>typeof r!=="string"||!MEANING_RE.test(r)))return"unknown row field";continue}
    if(k==="qrFields"){if(!Array.isArray(v)||v.length>20||v.some(f=>typeof f!=="string"||!/^(brand:(name|addr|tel|mail|web|session)|[a-z][a-z0-9_]{0,39})$/.test(f)))return"bad QR contents";continue}   // Q1
    if(k==="labels"){if(!v||typeof v!=="object"||Array.isArray(v))return"labels must be a list";const ks=Object.keys(v);if(ks.length>30||ks.some(lk=>!MEANING_RE.test(lk)||typeof v[lk]!=="string"||v[lk].length>80))return"bad row label";continue}
    return"unknown setting "+String(k).slice(0,30)}
  return""}
/* validate(design object) -> "" when fine, otherwise the problem in plain words */
function validate(d){
  if(!d||typeof d!=="object"||Array.isArray(d))return"The design could not be read.";
  if(d.format!=="md-card-design"||d.fv!==1)return"This is not a Template Builder design.";
  if(!(typeof d.w==="number"&&d.w>=20&&d.w<=250&&typeof d.h==="number"&&d.h>=20&&d.h<=250))return"Card size must be 20 to 250 mm.";
  for(const side of ["front","back"]){const objs=d[side];if(!Array.isArray(objs))return`The ${side} side is missing.`;if(objs.length>400)return`Too many objects on the ${side} side (400 at most).`;
    const seen={};for(let i=0;i<objs.length;i++){const bad=checkObj(objs[i]);if(bad)return`The ${side} side, object ${i+1}: ${bad}`;if(seen[objs[i].id])return`Two objects on the ${side} side have the same id: ${objs[i].id}`;seen[objs[i].id]=1}}
  if(has(d,"palette")){const p=d.palette;if(!p||typeof p!=="object"||Array.isArray(p))return"The design's own colours could not be read.";for(const k in p)if(has(p,k)&&(!["c1","c2","c3"].includes(k)||typeof p[k]!=="string"||!/^#[0-9a-fA-F]{6}$/.test(p[k])))return"The design's own colours must be 3 colours like #1b3a8c.";if(!["c1","c2","c3"].every(k=>has(p,k)))return"The design's own colours must be 3 colours like #1b3a8c."}
  for(const k in d)if(has(d,k)&&!["format","fv","w","h","front","back","palette"].includes(k))return"Unknown setting: "+k;
  return""}
/* ===================== templates (design data in mm, colours from the school's brand kit) ===================== */
const T={};
T.classic={name:"Saffron classic",w:54,h:86,objs:[
 {id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"#ffffff"},
 {id:"tint",type:"path",name:"Background tint",d:"M0,22 C18,16 36,26 54,20 L54,86 L0,86Z",fill:"lin:90:#ffffff:#fff7f0"},
 {id:"head",type:"path",name:"Header band",d:"M0,0 H54 V17.5 C40,21.5 16,13.5 0,19.5Z",fill:"lin:90:@c1+12:@c1-18"},
 {id:"hpat",type:"path",name:"Header pattern",d:"M0,0 H54 V17.5 C40,21.5 16,13.5 0,19.5Z",fill:"pat:dots:#ffffff:.10"},
 {id:"wave",type:"path",name:"White wave",d:"M0,19.5 C16,13.5 40,21.5 54,17.5 L54,20.6 C40,24.6 16,16.6 0,22.6Z",fill:"#ffffff",shadow:1},
 {id:"line",type:"path",name:"Green line",d:"M0,22.6 C16,16.6 40,24.6 54,20.6 L54,21.5 C40,25.5 16,17.5 0,23.5Z",fill:"@c2"},
 {id:"title",type:"text",name:"School name",x:2,y:2,w:50,h:5.8,bind:"brand:name",font:"Oswald",size:5.4,weight:700,color:"#ffffff",align:"c",stretch:90,outline:0.55,outlineColor:"@c1-55",ls:.1,shadow:1,fit:0.68},
 {id:"addr",type:"text",name:"School address",x:2,y:8.1,w:50,h:3.4,bind:"brand:addr",font:"Arimo",size:2.35,weight:700,color:"#ffffff",align:"c",prefix:"Add: ",fit:0.75},
 {id:"tel",type:"text",name:"School phone",x:2,y:11.3,w:50,h:3,bind:"brand:tel",font:"Arimo",size:1.85,weight:700,color:"#fff3e6",align:"c",prefix:"Mob. +91 ",fit:0.8},
 {id:"rays",type:"rays",name:"Sunburst",cx:10.5,cy:31,r:11,n:22,fill:"@c1",op:.9},
 {id:"logo",type:"logo",name:"School logo",x:3.5,y:24,w:14,h:14,shadow:1},
 {id:"pf",type:"rect",name:"Photo border",x:31.2,y:21.6,w:18.6,h:20.6,fill:"lin:135:@c2+15:@c2-20",r:.4,shadow:1},
 {id:"photo",type:"photo",name:"Photo frame",x:32,y:22.4,w:17,h:19,shape:"rect",ring:0.5,ringColor:"#ffffff"},
 {id:"clsl",type:"text",name:"Class label",x:3,y:38.6,w:15,h:3,text:"Class",font:"Arimo",size:2.4,weight:400,color:"#222222",align:"c"},
 {id:"splash",type:"splash",name:"Brush splash",x:2,y:41.2,w:17,h:5,fill:"lin:0:@c1-5:@c1+15",seed:5},
 {id:"cls",type:"text",name:"Class",x:2,y:41.4,w:17,h:4.6,bind:"class_section",font:"Arimo",size:2.7,weight:700,color:"#ffffff",align:"c",fit:0.7},
 {id:"srl",type:"text",name:"S.No. label",x:22,y:42.8,w:9,h:3,text:"S.No.",showIf:"sr_no",font:"Arimo",size:2.5,weight:400,color:"#111111",align:"r"},
 {id:"sr",type:"text",name:"S.No.",x:31.6,y:42.8,w:15,h:3,bind:"sr_no",font:"Arimo",size:2.5,weight:700,color:"#c92a2a",align:"l"},
 {id:"name",type:"text",name:"Student name",x:2,y:46.6,w:50,h:5,bind:"name",font:"Arimo",size:3.7,weight:700,color:"@c3!",align:"c",upper:true,fit:0.55},
 {id:"rows",type:"rows",name:"Details rows",x:2.5,y:51.8,w:47,rows:["father_name","mother_name","dob","phone","address"],labels:{father_name:"F.Name",mother_name:"M.Name",dob:"DOB",phone:"Mobile No.",address:"Address"},layout:"colon",maxH:22,labelW:13.2,size:2.3,font:"Arimo",labelColor:"#111111",valueColor:"#111111",hang:true,style:"plain",sep:"none",lines:3},
 {id:"sw1",type:"path",name:"Grey swoosh",d:"M0,70 C9,77 19,82 38,86 L35,86 C19,83 8,78 0,73Z",fill:"#c9ced6"},
 {id:"sw2",type:"path",name:"Green swoosh",d:"M0,73.5 C8,79 17,83 33,86 L0,86Z",fill:"lin:0:@c2-15:@c2+20"},
 {id:"corner",type:"path",name:"Corner",d:"M54,79 C50,82.5 46.5,84.8 42,86 L54,86Z",fill:"lin:90:@c1+10:@c1-15"},
 {id:"sign",type:"sign",name:"Signature",x:38,y:74.5,w:13.5,h:8.5}]};
T.wave={name:"Royal wings",w:54,h:86,objs:[
 {id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"lin:90:#ffffff:#eef3fb"},
 {id:"logo",type:"logo",name:"School logo",x:2.2,y:2.4,w:11.5,h:11.5},
 {id:"div",type:"line",name:"Divider",x1:15,y1:3,x2:15,y2:13,color:"@c3",sw:.3},
 {id:"title",type:"text",name:"School name",x:16,y:2.6,w:36,h:6,bind:"brand:name",font:"Arimo",size:4.3,weight:700,color:"@c1!",align:"l",fit:0.55},
 {id:"pin",type:"icon",name:"Pin icon",kind:"address",x:16,y:9.3,s:2.4,color:"#b5651d"},
 {id:"addr",type:"text",name:"School address",x:18.6,y:8.9,w:33.4,h:3.8,bind:"brand:addr",font:"Arimo",size:1.95,weight:700,color:"#2b2b2b",align:"l",upper:true,fit:0.95,lines:2},
 {id:"wl1",type:"path",name:"Wing left dark",d:"M0,17 C9,19 16,24 22,30 L21,37 C15,31 8,27 0,26Z",fill:"lin:0:@c1-35:@c1+5"},
 {id:"wr1",type:"path",name:"Wing right dark",d:"M54,17 C45,19 38,24 32,30 L33,37 C39,31 46,27 54,26Z",fill:"lin:180:@c1-35:@c1+5"},
 {id:"wl2",type:"path",name:"Wing left light",d:"M0,24 C8,25.5 15,29 21,34 L21,38 C15,34 8,31 0,30.5Z",fill:"lin:0:@c1+35:@c1+65",op:.95},
 {id:"wr2",type:"path",name:"Wing right light",d:"M54,24 C46,25.5 39,29 33,34 L33,38 C39,34 46,31 54,30.5Z",fill:"lin:180:@c1+35:@c1+65",op:.95},
 {id:"wl3",type:"path",name:"Wing left shine",d:"M0,20.5 C9,22.3 16,26.5 21.6,32 L21.5,32.8 C15.5,27.6 8.5,23.6 0,21.6Z",fill:"#ffffff",op:.7},
 {id:"wr3",type:"path",name:"Wing right shine",d:"M54,20.5 C45,22.3 38,26.5 32.4,32 L32.5,32.8 C38.5,27.6 45.5,23.6 54,21.6Z",fill:"#ffffff",op:.7},
 {id:"pr",type:"ellipse",name:"Photo ring",cx:27,cy:28.5,rx:11.6,ry:12.6,fill:"lin:90:@c1+10:@c1-30",shadow:1},
 {id:"photo",type:"photo",name:"Photo frame",x:16.6,y:17.1,w:20.8,h:22.8,shape:"oval",ring:0.8,ringColor:"#ffffff"},
 {id:"nbar",type:"rect",name:"Name bar",x:2,y:41.6,w:50,h:5,fill:"lin:90:@c1+5:@c1-30",r:1.4,shadow:1},
 {id:"name",type:"text",name:"Student name",x:3,y:41.9,w:48,h:4.4,bind:"name",font:"Poppins",size:3.1,weight:600,color:"#ffffff",align:"c",fit:0.65},
 {id:"cl1",type:"line",name:"Line left",x1:9,y1:49,x2:17.5,y2:49,color:"@c1",sw:.35,dots:1},
 {id:"cl2",type:"line",name:"Line right",x1:36.5,y1:49,x2:45,y2:49,color:"@c1",sw:.35,dots:1},
 {id:"cls",type:"text",name:"Class",x:17,y:47.3,w:20,h:3.4,bind:"class_section",font:"Arimo",size:2.3,weight:700,color:"#ffffff",align:"c",badge:"lin:90:@c1+15:@c1-15",prefix:"CLASS-",fit:0.8},
 {id:"rows",type:"rows",name:"Details rows",x:3,y:51.8,w:48.5,rows:["father_name","dob","address","phone"],maxH:12.4,labels:{father_name:"FATHER'S NAME",dob:"DATE OF BIRTH",address:"ADDRESS",phone:"MOBILE NO."},layout:"column",labelW:16.5,size:1.95,font:"Arimo",labelColor:"#1a1a1a",valueColor:"#111111",labelBold:true,hang:true,style:"icon",sep:"dotted",lines:2},
 {id:"sign",type:"sign",name:"Signature",x:38.5,y:63.4,w:13,h:5.6,label:"PRINCIPAL SIGN"},
 {id:"f1",type:"path",name:"Footer light",d:"M0,68.5 C18,74.5 36,65.5 54,72.5 L54,75.5 C36,68.5 18,77.5 0,71.5Z",fill:"@c1+45"},
 {id:"f2",type:"path",name:"Footer",d:"M0,71.5 C18,77.5 36,68.5 54,75.5 L54,86 L0,86Z",fill:"lin:90:@c1+5:@c1-35"},
 {id:"sesl",type:"text",name:"Session label",x:3,y:73.6,w:14,h:2.6,text:"SESSION",font:"Arimo",size:1.8,weight:700,color:"#dbe6ff",align:"l"},
 {id:"sess",type:"text",name:"Session",x:3,y:76.2,w:16,h:3.2,bind:"brand:session",font:"Arimo",size:2.6,weight:700,color:"@c1+62",align:"l"},
 {id:"fsep",type:"line",name:"Footer line",x1:2,y1:80.4,x2:52,y2:80.4,color:"#ffffff",sw:.15,op:.5},
 {id:"fic",type:"icon",name:"Phone icon",kind:"phone",x:3,y:81.2,s:2.5,color:"#ffffff",ring:1},
 {id:"ftel",type:"text",name:"School phone",x:6.4,y:81.1,w:45,h:2.8,bind:"brand:tel",font:"Arimo",size:2,weight:700,color:"#ffffff",align:"l",fit:0.7}]};
T.bars={name:"Sunset arcs",w:54,h:86,objs:[
 {id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"#ffffff"},
 {id:"a1",type:"path",name:"Arc yellow",d:"M0,0 H54 V12.5 C38,5 18,6.5 0,21Z",fill:"lin:90:@c2+10:@c2-10"},
 {id:"a2",type:"path",name:"Arc orange",d:"M0,0 H54 V9.5 C38,2.6 18,4 0,17.5Z",fill:"@mix:c2:c3:.5"},
 {id:"a3",type:"path",name:"Arc red",d:"M0,0 H54 V6.5 C38,0.8 18,1.6 0,13.8Z",fill:"lin:0:@c3-15:@c3+10"},
 {id:"a4",type:"path",name:"Arc shine",d:"M0,21 C18,6.5 38,5 54,12.5 L54,13.3 C38,6 18,7.5 0,22Z",fill:"#ffffff",op:.9},
 {id:"b1",type:"path",name:"Bottom yellow",d:"M54,60 C50,72 38,82 22,86 L54,86Z",fill:"lin:90:@c2+10:@c2-10"},
 {id:"b2",type:"path",name:"Bottom orange",d:"M54,65 C50,75 41,83 29,86 L54,86Z",fill:"@mix:c2:c3:.5"},
 {id:"b3",type:"path",name:"Bottom red",d:"M54,70 C51,78 44,84 36,86 L54,86Z",fill:"lin:90:@c3+5:@c3-15"},
 {id:"logo",type:"logo",name:"School logo",x:2.6,y:14.2,w:12.5,h:12.5,shadow:1},
 {id:"title",type:"text",name:"School name",x:16,y:14.4,w:36,h:5.8,bind:"brand:name",font:"Oswald",size:4.8,weight:600,color:"#161616",align:"l",stretch:88,fit:0.58},
 {id:"tel",type:"text",name:"School phone",x:16,y:20.4,w:36,h:2.6,bind:"brand:tel",font:"Arimo",size:1.85,weight:700,color:"#1f1f1f",align:"l",prefix:"Contact No.: ",fit:0.62},
 {id:"pin",type:"icon",name:"Pin icon",kind:"address",x:16,y:23.1,s:2.2,color:"#b5651d"},
 {id:"addr",type:"text",name:"School address",x:18.4,y:22.8,w:33.6,h:2.6,bind:"brand:addr",font:"Arimo",size:1.85,weight:700,color:"#1f1f1f",align:"l",fit:0.62},
 {id:"idc",type:"text",name:"Identity card",x:14,y:26.6,w:26,h:3.6,text:"IDENTITY CARD",font:"Arimo",size:2.4,weight:700,italic:true,color:"#ffffff",align:"c",badge:"lin:90:@c1+15:@c1-20"},
 {id:"sidl",type:"text",name:"ID label",x:10,y:31,w:16,h:3,text:"student id",font:"Arimo",size:2.2,weight:400,color:"#333333",align:"r"},
 {id:"sid",type:"text",name:"Student ID",x:27,y:31,w:16,h:3,bind:"student_id",font:"Arimo",size:2.6,weight:700,color:"#111111",align:"l"},
 {id:"band",type:"rect",name:"Side band",x:2,y:36,w:50,h:9,fill:"lin:90:@c2+25:@c2+5"},
 {id:"pfb",type:"rect",name:"Photo panel",x:16.5,y:33.6,w:21,h:20.6,fill:"lin:90:@c1+10:@c1-25",r:4,shadow:1},
 {id:"photo",type:"photo",name:"Photo frame",x:17.6,y:34.4,w:18.8,h:18.8,shape:"circle",ring:0.6,ringColor:"#ffffff"},
 {id:"sesl",type:"text",name:"Session label",x:2.5,y:36.8,w:13,h:3.6,text:"Session",font:"Oswald",size:3,weight:500,color:"#222222",align:"c"},
 {id:"sess",type:"text",name:"Session",x:2.5,y:40.3,w:13,h:3.6,bind:"brand:session",font:"Oswald",size:3,weight:600,color:"#222222",align:"c"},
 {id:"clsl",type:"text",name:"Class label",x:38.5,y:36.8,w:13,h:3.6,text:"Class",font:"Oswald",size:3,weight:500,color:"#222222",align:"c"},
 {id:"cls",type:"text",name:"Class",x:38.5,y:40.3,w:13,h:3.6,bind:"class_section",font:"Arimo",size:2.6,weight:700,color:"@c3!",align:"c",fit:0.7},
 {id:"name",type:"text",name:"Student name",x:2,y:55,w:50,h:4.6,bind:"name",font:"Poppins",size:3.4,weight:500,color:"@c3!",align:"c",fit:0.62},
 {id:"rows",type:"rows",name:"Details rows",x:5,y:60.2,w:42,rows:["father_name","dob","transport","phone","address"],labels:{father_name:"",dob:"",transport:"Bus",phone:"",address:""},layout:"inline",maxH:24,labelW:0,size:2.15,font:"Arimo",labelColor:"#ffffff",valueColor:"#ffffff",upper:false,hang:true,style:"bar",sep:"none",lines:2}]};
T.green={name:"Emerald stripes · Hindi",w:54,h:86,objs:[
 {id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"#ffffff"},
 {id:"s1",type:"path",name:"Stripe top dark",d:"M30,0 L54,0 L54,20Z",fill:"lin:135:@c1+10:@c1-25"},
 {id:"s2",type:"path",name:"Stripe top light",d:"M40,0 L54,0 L54,11.6Z",fill:"@c1+35"},
 {id:"s3",type:"line",name:"Stripe line 1",x1:26.5,y1:0,x2:54,y2:23.5,color:"@c1",sw:.9},
 {id:"s4",type:"line",name:"Stripe line 2",x1:33,y1:9.5,x2:44,y2:18.8,color:"@c1-20",sw:.9},
 {id:"s5",type:"path",name:"Stripe bottom dark",d:"M0,64 L24,86 L0,86Z",fill:"lin:315:@c1+10:@c1-25"},
 {id:"s6",type:"path",name:"Stripe bottom light",d:"M0,75 L12.2,86 L0,86Z",fill:"@c1+35"},
 {id:"s7",type:"line",name:"Stripe line 3",x1:0,y1:60,x2:28.5,y2:86,color:"@c1",sw:.9},
 {id:"s8",type:"line",name:"Stripe line 4",x1:9,y1:71.8,x2:19,y2:80.6,color:"@c1-20",sw:.9},
 {id:"wm",type:"logo",name:"Watermark logo",x:13,y:52,w:28,h:28,op:.1},
 {id:"logo",type:"logo",name:"School logo",x:19.7,y:2.2,w:14.6,h:14.6,shadow:1},
 {id:"title",type:"text",name:"School name",x:2,y:17.4,w:50,h:5.4,bind:"brand:name",font:"Oswald",size:4.8,weight:700,color:"@c2!",align:"c",stretch:92,ls:.08,fit:0.6},
 {id:"addr",type:"text",name:"School address",x:2,y:22.6,w:50,h:2.8,bind:"brand:addr",font:"Arimo",size:1.85,weight:400,color:"#333333",align:"c",prefix:"Add. ",upper:true,fit:0.7},
 {id:"sr",type:"text",name:"S.No.",x:2.5,y:31,w:12,h:5,bind:"sr_no",font:"Arimo",size:3.6,weight:700,color:"#111111",align:"c"},
 {id:"pf",type:"rect",name:"Photo border",x:16.2,y:26.4,w:18.6,h:21.2,fill:"@c2",r:.3,shadow:1},
 {id:"photo",type:"photo",name:"Photo frame",x:17,y:27.2,w:17,h:19.6,shape:"rect",ring:0.45,ringColor:"#ffffff"},
 {id:"clsl",type:"text",name:"Class label",x:37,y:28.2,w:15,h:3.2,text:"कक्षा",font:"Noto Sans Devanagari",size:2.4,weight:600,color:"@c3!",align:"c"},
 {id:"burst",type:"burst",name:"Starburst",cx:44.5,cy:36.3,r:7.4,ri:5.9,n:22,fill:"lin:90:@c1+10:@c1-20",shadow:1},
 {id:"cls",type:"text",name:"Class",x:38,y:34,w:13,h:4.6,bind:"class_section",font:"Arimo",size:3,weight:700,color:"#ffffff",align:"c",fit:0.6},
 {id:"name",type:"text",name:"Student name",x:2,y:48.2,w:50,h:4.6,bind:"name",font:"Poppins",size:3.3,weight:600,color:"@c2!",align:"c",fit:0.62},
 {id:"rows",type:"rows",name:"Details rows",x:3.5,y:53.6,w:47,rows:["father_name","dob","phone","blood_group","address"],labels:{father_name:"पिता का नाम",dob:"जन्मतिथि",phone:"मोबाइल नं.",blood_group:"रक्त समूह",address:"पता"},labelFont:"Noto Sans Devanagari",layout:"colon",maxH:21,labelW:14.2,size:2.3,font:"Poppins",labelColor:"@c3!",valueColor:"@c3-20!",upper:false,hang:true,style:"plain",sep:"none",lines:2},
 {id:"sign",type:"sign",name:"Signature",x:37,y:75,w:14,h:8}]};
const BACK={w:54,h:86,objs:[
 {id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"lin:90:#ffffff:#eef3fb"},
 {id:"hw",type:"path",name:"Top wave",d:"M0,0 H54 V8 C38,13 16,4 0,10Z",fill:"lin:90:@c1+5:@c1-30"},
 {id:"hw2",type:"path",name:"Top wave light",d:"M0,10 C16,4 38,13 54,8 L54,10 C38,15 16,6 0,12Z",fill:"@c1+45"},
 {id:"hl",type:"line",name:"Line left",x1:6,y1:17.6,x2:14,y2:17.6,color:"@c1",sw:.35,dots:1},
 {id:"hr",type:"line",name:"Line right",x1:40,y1:17.6,x2:48,y2:17.6,color:"@c1",sw:.35,dots:1},
 {id:"ht",type:"text",name:"Heading",x:14,y:15.8,w:26,h:3.8,text:"INSTRUCTIONS",font:"Oswald",size:2.7,weight:600,color:"#ffffff",align:"c",badge:"lin:90:@c1+10:@c1-25",ls:.12},
 {id:"i1",type:"text",name:"Line 1",x:4,y:22.5,w:46,h:3.6,text:"This card is the property of the school.",font:"Arimo",size:2.1,weight:700,color:"#1f1f1f",align:"l",bullet:"@c1"},
 {id:"i2",type:"text",name:"Line 2",x:4,y:27.5,w:46,h:3.6,text:"This card is not transferable.",font:"Arimo",size:2.1,weight:700,color:"#1f1f1f",align:"l",bullet:"@c1"},
 {id:"i3",type:"text",name:"Line 3",x:4,y:32.5,w:46,h:3.6,text:"Report loss of this card at once.",font:"Arimo",size:2.1,weight:700,color:"#1f1f1f",align:"l",bullet:"@c1"},
 {id:"i4",type:"text",name:"Line 4",x:4,y:37.5,w:46,h:3.6,text:"Return it when leaving the school.",font:"Arimo",size:2.1,weight:700,color:"#1f1f1f",align:"l",bullet:"@c1"},
 {id:"qr",type:"qr",name:"QR code",x:20,y:43,w:14,h:14,shadow:1},
 {id:"fb",type:"path",name:"Footer",d:"M0,63 C16,58 38,67 54,61 L54,86 L0,86Z",fill:"lin:90:@c1+5:@c1-35"},
 {id:"fb2",type:"path",name:"Footer light",d:"M0,60.5 C16,55.5 38,64.5 54,58.5 L54,61 C38,67 16,58 0,63Z",fill:"@c1+45"},
 {id:"fn",type:"text",name:"School name",x:2,y:66.5,w:50,h:5,bind:"brand:name",font:"Oswald",size:3.9,weight:600,color:"#ffffff",align:"c",ls:.08,fit:0.6},
 {id:"fa",type:"text",name:"Address",x:2,y:72,w:50,h:3,bind:"brand:addr",font:"Arimo",size:2,weight:700,color:"#ffffff",align:"c",fit:0.7},
 {id:"ft",type:"text",name:"Phone",x:2,y:75.4,w:50,h:3,bind:"brand:tel",font:"Arimo",size:2,weight:700,color:"#ffffff",align:"c",prefix:"Phone ",fit:0.7},
 {id:"fs",type:"text",name:"Session",x:2,y:79.4,w:50,h:3,bind:"brand:session",font:"Arimo",size:1.9,weight:400,color:"#cfe0ff",align:"c",prefix:"Valid for session ",fit:0.7}]};


/* starting points for a new design (front from T, back side shared). Not a library: a copy is made and saved as the user's own design. */
const BLANK={name:"Blank card",w:54,h:86,objs:[{id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"#ffffff"}]};
function starter(key){const f=key==="blank"?BLANK:T[key];if(!f)return null;const d={format:"md-card-design",fv:1,w:f.w,h:f.h,front:JSON.parse(JSON.stringify(f.objs)),back:JSON.parse(JSON.stringify(key==="blank"?[{id:"bg",type:"rect",name:"Background",x:0,y:0,w:54,h:86,fill:"#ffffff"}]:BACK.objs))};
  d.front.concat(d.back).forEach(o=>{if(o.id==="bg")o.locked=true});return d}
/* colour themes (T1b.3): a design can keep its own 3 colours instead of the school's */
const THEMES=[["Royal blue & gold","#1b3a8c","#f2b705","#0d1b4c"],["Maroon & cream","#7a1f2b","#e9cf9e","#4a0e17"],["Emerald & white","#0b7a4b","#a8e0c4","#064d2f"],["Navy & orange","#14213d","#fca311","#0a1124"],
 ["Purple & silver","#5b2a86","#b9b9cc","#34174f"],["Saffron & green","#e8791e","#138808","#8a4b0f"],["Teal & coral","#0f7c80","#ff7f6b","#08494b"],["Black & gold","#1a1a1a","#d4af37","#000000"],
 ["Sky & navy","#3a9ad9","#0b2e59","#1d5f8f"],["Red & black","#c62828","#212121","#7f1414"],["Plum & pink","#6a1b4d","#f48fb1","#3d0f2c"],["Olive & mustard","#556b2f","#e1ad01","#33401c"],
 ["Brown & beige","#6d4c41","#d7c4a5","#3e2723"],["Green & yellow","#2e7d32","#fbc02d","#1b5e20"],["Indigo & sky","#283593","#4fc3f7","#1a237e"],["Wine & rose gold","#5d1a2e","#d9a38c","#36101b"]];
const STARTERS=[["blank","Blank card"]].concat(Object.keys(T).map(k=>[k,T[k].name]));
/* ===================== renderer: one engine for every card ===================== */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let cv=null;try{cv=document.createElement("canvas").getContext("2d")}catch(e){cv=null}
function tw(t,font,size,weight,ls){let w;if(cv&&cv.measureText){cv.font=`${weight||400} ${size*10}px "${font}"`;w=cv.measureText(t).width/10}else w=String(t).length*size*((weight||400)>=600?.6:.55);return w+(ls||0)*Math.max(0,String(t).length-1)}
function seeded(n){let s=n||1;return()=>(s=s*16807%2147483647)/2147483647}
/* paint: plain colour, "lin:angle:a:b", "rad:a:b", "pat:dots:colour:opacity" */
function paint(f,s,defs,id){if(!f)return"none";
  if(f.startsWith("mlin:")||f.startsWith("mrad:")){const p=f.split(":"),lin=p[0]==="mlin";let head,st;   // I2a: 2-8 colours
    if(lin){const r=(+p[1])*Math.PI/180,x=Math.cos(r),y=Math.sin(r);head=`<linearGradient id="${id}" x1="${(.5-x/2).toFixed(3)}" y1="${(.5-y/2).toFixed(3)}" x2="${(.5+x/2).toFixed(3)}" y2="${(.5+y/2).toFixed(3)}">`;st=p.slice(2)}
    else{head=`<radialGradient id="${id}" cx="${+p[1]}" cy="${+p[2]}" r="${+p[3]}">`;st=p.slice(4)}
    defs.push(head+st.map(t=>{const[c,o]=t.split("~");return`<stop offset="${(Math.min(100,Math.max(0,+o))/100).toFixed(4).replace(/\.?0+$/,"")||0}" stop-color="${col(c,s)}"/>`}).join("")+(lin?"</linearGradient>":"</radialGradient>"));return`url(#${id})`}
  if(f.startsWith("lin:")){const[,a,c1,c2]=f.split(":");const r=(+a)*Math.PI/180,x=Math.cos(r),y=Math.sin(r);defs.push(`<linearGradient id="${id}" x1="${(.5-x/2).toFixed(3)}" y1="${(.5-y/2).toFixed(3)}" x2="${(.5+x/2).toFixed(3)}" y2="${(.5+y/2).toFixed(3)}"><stop offset="0" stop-color="${col(c1,s)}"/><stop offset="1" stop-color="${col(c2,s)}"/></linearGradient>`);return`url(#${id})`}
  if(f.startsWith("rad:")){const[,c1,c2]=f.split(":");defs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${col(c1,s)}"/><stop offset="1" stop-color="${col(c2,s)}"/></radialGradient>`);return`url(#${id})`}
  if(f.startsWith("pat:")){const[,k,c,o]=f.split(":"),cc=col(c,s);
    const P={dots:[1.4,1.4,`<circle cx=".7" cy=".7" r=".22" fill="${cc}" opacity="${o}"/>`],
      stripes:[1.6,1.6,`<path d="M-.4,.4 L.4,-.4 M0,1.6 L1.6,0 M1.2,2 L2,1.2" stroke="${cc}" stroke-width=".32" opacity="${o}"/>`],
      lines:[2,1.1,`<rect x="0" y="0" width="2" height=".18" fill="${cc}" opacity="${o}"/>`],
      grid:[1.6,1.6,`<path d="M0,0 H1.6 M0,0 V1.6" stroke="${cc}" stroke-width=".14" fill="none" opacity="${o}"/>`],
      checks:[2,2,`<rect x="0" y="0" width="1" height="1" fill="${cc}" opacity="${o}"/><rect x="1" y="1" width="1" height="1" fill="${cc}" opacity="${o}"/>`],
      waves:[4,1.4,`<path d="M0,.7 C1,0 1,1.4 2,.7 C3,0 3,1.4 4,.7" stroke="${cc}" stroke-width=".16" fill="none" opacity="${o}"/>`],
      guilloche:[6,2.4,`<path d="M0,1.2 C1.5,-.2 1.5,2.6 3,1.2 C4.5,-.2 4.5,2.6 6,1.2 M0,1.2 C1.5,2.6 1.5,-.2 3,1.2 C4.5,2.6 4.5,-.2 6,1.2 M0,.6 C1.5,1.8 1.5,-.6 3,.6 C4.5,1.8 4.5,-.6 6,.6 M0,1.8 C1.5,.6 1.5,3 3,1.8 C4.5,.6 4.5,3 6,1.8" stroke="${cc}" stroke-width=".07" fill="none" opacity="${o}"/>`]}[k]||null;
    const pp=P||[1.4,1.4,`<circle cx=".7" cy=".7" r=".22" fill="${cc}" opacity="${o}"/>`];
    defs.push(`<pattern id="${id}" width="${pp[0]}" height="${pp[1]}" patternUnits="userSpaceOnUse">${pp[2]}</pattern>`);return`url(#${id})`}
  return col(f,s)}
function wrap(t,max,font,size,weight){const words=String(t).split(/\s+/).filter(Boolean),out=[];let cur="";for(const w of words){const n=cur?cur+" "+w:w;if(tw(n,font,size,weight)<=max||!cur)cur=n;else{out.push(cur);cur=w}}if(cur)out.push(cur);return out}
function icon(kind,x,y,s,c){const r=s/2,cx=x+r,cy=y+r;const p={
 father_name:`<circle cx="${cx}" cy="${cy-r*.28}" r="${r*.3}" fill="${c}"/><path d="M${cx-r*.62},${cy+r*.68} C${cx-r*.6},${cy+r*.05} ${cx+r*.6},${cy+r*.05} ${cx+r*.62},${cy+r*.68}Z" fill="${c}"/>`,
 dob:`<rect x="${x+s*.2}" y="${y+s*.26}" width="${s*.6}" height="${s*.54}" rx="${s*.07}" fill="none" stroke="${c}" stroke-width="${s*.09}"/><rect x="${x+s*.2}" y="${y+s*.26}" width="${s*.6}" height="${s*.15}" fill="${c}"/><rect x="${x+s*.3}" y="${y+s*.52}" width="${s*.12}" height="${s*.1}" fill="${c}"/><rect x="${x+s*.5}" y="${y+s*.52}" width="${s*.12}" height="${s*.1}" fill="${c}"/>`,
 phone:`<path d="M${x+s*.3},${y+s*.18} C${x+s*.22},${y+s*.22} ${x+s*.18},${y+s*.3} ${x+s*.2},${y+s*.4} C${x+s*.28},${y+s*.62} ${x+s*.42},${y+s*.74} ${x+s*.62},${y+s*.82} C${x+s*.72},${y+s*.84} ${x+s*.78},${y+s*.78} ${x+s*.82},${y+s*.7} L${x+s*.66},${y+s*.58} L${x+s*.56},${y+s*.66} C${x+s*.46},${y+s*.6} ${x+s*.4},${y+s*.52} ${x+s*.36},${y+s*.44} L${x+s*.44},${y+s*.34}Z" fill="${c}"/>`,
 address:`<path d="M${cx},${y+s*.9} C${cx-r*.2},${y+s*.7} ${cx-r*.72},${cy+r*.1} ${cx-r*.72},${cy-r*.28} C${cx-r*.72},${cy-r*.72} ${cx-r*.36},${y+s*.08} ${cx},${y+s*.08} C${cx+r*.36},${y+s*.08} ${cx+r*.72},${cy-r*.72} ${cx+r*.72},${cy-r*.28} C${cx+r*.72},${cy+r*.1} ${cx+r*.2},${y+s*.7} ${cx},${y+s*.9}Z" fill="${c}"/><circle cx="${cx}" cy="${cy-r*.28}" r="${r*.26}" fill="#fff"/>`,
 transport:`<rect x="${x+s*.18}" y="${y+s*.18}" width="${s*.64}" height="${s*.52}" rx="${s*.1}" fill="${c}"/><rect x="${x+s*.26}" y="${y+s*.26}" width="${s*.48}" height="${s*.2}" rx="${s*.03}" fill="#fff"/><circle cx="${x+s*.33}" cy="${y+s*.76}" r="${s*.08}" fill="${c}"/><circle cx="${x+s*.67}" cy="${y+s*.76}" r="${s*.08}" fill="${c}"/>`,
 blood_group:`<path d="M${cx},${y+s*.1} C${cx+r*.85},${cy} ${cx+r*.62},${y+s*.88} ${cx},${y+s*.88} C${cx-r*.62},${y+s*.88} ${cx-r*.85},${cy} ${cx},${y+s*.1}Z" fill="${c}"/>`};return p[kind]||p.father_name}
function photoArt(n,x,y,w,h,uid){
  const g=`pg${uid}`,b=`pb${uid}`;
  const bg=["#dfe5ec","#b9d4ee","#cfe8e1","#f0dcc4","#dcd0ea"][n],sk=["#aeb8c3","#efc29c","#d7a57b","#e2b38d","#c9926a"][n],hair=["#8e9aa6","#2a1b12","#161616","#3b2415","#121212"][n],shirt=["#8e9aa6","#f4f6f8","#dbe7f3","#ffffff","#e8f0e6"][n];
  let o=`<defs><radialGradient id="${b}" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${shade(bg,40)}"/><stop offset="1" stop-color="${bg}"/></radialGradient><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(sk,12)}"/><stop offset="1" stop-color="${shade(sk,-10)}"/></linearGradient></defs>`;
  o+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${b})"/>`;
  const cx=x+w/2;
  o+=`<path d="M${x+w*.08},${y+h} C${x+w*.1},${y+h*.78} ${x+w*.28},${y+h*.7} ${cx},${y+h*.69} C${x+w*.72},${y+h*.7} ${x+w*.9},${y+h*.78} ${x+w*.92},${y+h}Z" fill="${shirt}"/>`;
  if(n){o+=`<path d="M${cx-w*.08},${y+h*.66} L${cx},${y+h*.8} L${cx+w*.08},${y+h*.66}Z" fill="${shade(sk,-8)}"/><path d="M${cx-w*.16},${y+h*.7} L${cx},${y+h*.8} L${cx+w*.16},${y+h*.7} L${cx+w*.12},${y+h*.68} L${cx},${y+h*.76} L${cx-w*.12},${y+h*.68}Z" fill="#c9d3dd"/><rect x="${cx-w*.06}" y="${y+h*.56}" width="${w*.12}" height="${h*.12}" fill="url(#${g})"/>`}
  else o+=`<rect x="${cx-w*.07}" y="${y+h*.55}" width="${w*.14}" height="${h*.13}" fill="${sk}"/>`;
  o+=`<ellipse cx="${cx}" cy="${y+h*.42}" rx="${w*.2}" ry="${h*.2}" fill="${n?`url(#${g})`:sk}"/>`;
  if(n){o+=`<path d="M${cx-w*.21},${y+h*.42} C${cx-w*.23},${y+h*.2} ${cx+w*.23},${y+h*.18} ${cx+w*.21},${y+h*.42} C${cx+w*.17},${y+h*.3} ${cx+w*.05},${y+h*.27} ${cx-w*.04},${y+h*.3} C${cx-w*.12},${y+h*.31} ${cx-w*.18},${y+h*.34} ${cx-w*.21},${y+h*.42}Z" fill="${hair}"/><ellipse cx="${cx-w*.075}" cy="${y+h*.43}" rx="${w*.018}" ry="${h*.012}" fill="#2a1d16"/><ellipse cx="${cx+w*.075}" cy="${y+h*.43}" rx="${w*.018}" ry="${h*.012}" fill="#2a1d16"/><path d="M${cx-w*.045},${y+h*.52} Q${cx},${y+h*.545} ${cx+w*.045},${y+h*.52}" fill="none" stroke="#8a4a3a" stroke-width="${w*.012}" stroke-linecap="round"/>`}
  else o+=`<text x="${cx}" y="${y+h*.95}" font-size="${w*.085}" text-anchor="middle" fill="#6b7684" font-family="Arimo" font-weight="700">NO PHOTO</text>`;
  return o}
/* photo frame shapes (T1b.2): square, rounded, circle, oval, arch, hexagon, octagon, shield, seal (star badge), scalloped */
function photoShape(k,x,y,w,h){const f=n=>+n.toFixed(3),P=pts=>`<path d="M${pts.map(p=>f(p[0])+","+f(p[1])).join(" L")}Z"/>`,cx=x+w/2,cy=y+h/2;
  if(k==="circle"||k==="oval")return`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(w/2)}" ry="${f(k==="circle"?w/2:h/2)}"/>`;
  if(k==="arch"){const r=w/2,ry=Math.min(r,h);return`<path d="M${f(x)},${f(y+h)} V${f(y+ry)} A${f(r)},${f(ry)} 0 0 1 ${f(x+w)},${f(y+ry)} V${f(y+h)}Z"/>`}
  if(k==="hex")return P([[cx,y],[x+w,y+h*.25],[x+w,y+h*.75],[cx,y+h],[x,y+h*.75],[x,y+h*.25]]);
  if(k==="oct"){const c=Math.min(w,h)*.29;return P([[x+c,y],[x+w-c,y],[x+w,y+c],[x+w,y+h-c],[x+w-c,y+h],[x+c,y+h],[x,y+h-c],[x,y+c]])}
  if(k==="shield")return`<path d="M${f(x)},${f(y)} H${f(x+w)} V${f(y+h*.55)} C${f(x+w)},${f(y+h*.8)} ${f(x+w*.62)},${f(y+h*.93)} ${f(cx)},${f(y+h)} C${f(x+w*.38)},${f(y+h*.93)} ${f(x)},${f(y+h*.8)} ${f(x)},${f(y+h*.55)}Z"/>`;
  if(k==="seal"){const n=16,pts=[];for(let i=0;i<n*2;i++){const a=i*Math.PI/n-Math.PI/2,r=i%2?.88:1;pts.push([cx+Math.cos(a)*w/2*r,cy+Math.sin(a)*h/2*r])}return P(pts)}
  if(k==="scallop"){const n=18,rx=w/2*.94,ry=h/2*.94,pts=[];for(let i=0;i<=n;i++){const a=i*2*Math.PI/n-Math.PI/2;pts.push([cx+Math.cos(a)*rx,cy+Math.sin(a)*ry])}
    let d=`M${f(pts[0][0])},${f(pts[0][1])}`;for(let i=1;i<=n;i++){const ch=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);d+=` A${f(ch*.55)},${f(ch*.55)} 0 0 1 ${f(pts[i][0])},${f(pts[i][1])}`}return`<path d="${d}Z"/>`}
  return`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${k==="rounded"?2:0}"/>`}
// pictures on designs (T1b.4): only uploaded to the platform's own Cloudinary
const SRC_RE=/^https:\/\/res\.cloudinary\.com\/ybh8palr\/image\/upload\/[A-Za-z0-9_\-\/.,]+\.(png|jpg|jpeg|webp)$/;
// I2c: a picture from an imported PDF waits in the browser until the design is saved. Its stand-in address (…/madhur_digitals/import/…) is drawn
// from the browser's copy (setSrcAlias, editor only); without that copy it is a lost picture (grey box) and can't be saved.
const PEND_RE=/\/madhur_digitals\/import\//,SRC_ALIAS={};
function setSrcAlias(src,url){if(url)SRC_ALIAS[src]=String(url);else delete SRC_ALIAS[src]}
const srcOk=v=>imgOk(v)&&SRC_RE.test(v)&&(!PEND_RE.test(v)||!!SRC_ALIAS[v]);
/* shape library (T1b.4): forms drawn in a box (x,y,w,h), so they move, resize and flip like any object */
const FORMS={triangle:"M.5,0 L1,1 L0,1Z",rtri:"M0,0 L1,0 L0,1Z",diamond:"M.5,0 L1,.5 L.5,1 L0,.5Z",
 pentagon:"M.5,0 L1,.38 L.81,1 L.19,1 L0,.38Z",hexagon:"M.25,0 L.75,0 L1,.5 L.75,1 L.25,1 L0,.5Z",
 star:"M.5,0 L.618,.35 L.98,.35 L.69,.57 L.8,.92 L.5,.71 L.2,.92 L.31,.57 L.02,.35 L.382,.35Z",
 arrow:"M0,.3 L.6,.3 L.6,0 L1,.5 L.6,1 L.6,.7 L0,.7Z",chevron:"M0,0 L.7,0 L1,.5 L.7,1 L0,1 L.3,.5Z",
 ribbon:"M0,0 L1,0 L.9,.5 L1,1 L0,1 L.1,.5Z",
 banner:"M0,.3 L.12,.3 L.12,.12 L.88,.12 L.88,.3 L1,.3 L.93,.6 L1,.9 L.88,.9 L.88,.85 L.12,.85 L.12,.9 L0,.9 L.07,.6Z",
 wave:"M0,0 L1,0 L1,.72 C.78,1 .55,.52 .3,.78 C.18,.9 .07,.88 0,.8Z",wave2:"M0,.55 C.28,.2 .55,.85 1,.35 L1,.62 C.55,1.08 .28,.45 0,.8Z",
 swoosh:"M0,1 C.32,.38 .68,.12 1,0 C.74,.3 .4,.62 0,1Z",arc:"M0,0 L1,0 L1,.6 C.7,1 .3,1 0,.6Z",diag:"M0,.6 L1,0 L1,.4 L0,1Z",
 corner:"M0,0 L1,0 C.45,.06 .06,.45 0,1Z",frame:"M0,0 L1,0 L1,1 L0,1Z M.07,.06 L.07,.94 L.93,.94 L.93,.06Z",
 tab:"M0,1 L0,.35 C0,.1 .1,0 .35,0 L.65,0 C.9,0 1,.1 1,.35 L1,1Z",leaf:"M.5,0 C.95,.35 1,.62 .5,1 C0,.62 .05,.35 .5,0Z",
 plus:"M.35,0 L.65,0 L.65,.35 L1,.35 L1,.65 L.65,.65 L.65,1 L.35,1 L.35,.65 L0,.65 L0,.35 L.35,.35Z"};
function formPath(k,x,y,w,h,fx,fy){
  if(k==="seal"){const n=20,pts=[];for(let i=0;i<n*2;i++){const a=i*Math.PI/n-Math.PI/2,r=i%2?.86:1;pts.push([.5+Math.cos(a)*.5*r,.5+Math.sin(a)*.5*r])}k=null;return mapPath("M"+pts.map(p=>p[0].toFixed(4)+","+p[1].toFixed(4)).join(" L")+"Z",x,y,w,h,fx,fy)}
  return mapPath(FORMS[k]||FORMS.triangle,x,y,w,h,fx,fy)}
// maps unit-square path data (M/L/C/Z with absolute "x,y" pairs) into the box, flipped if asked
function mapPath(d,x,y,w,h,fx,fy){return d.replace(/(-?[0-9.]+),(-?[0-9.]+)/g,(m,a,b)=>{const u=fx?1-+a:+a,v=fy?1-+b:+b;return (+(x+u*w).toFixed(3))+","+(+(y+v*h).toFixed(3))})}
const imgOk=u=>typeof u==="string"&&/^https:\/\/[^\s"'<>]+$/.test(u);
function logoArt(s,x,y,w,h,op,uid){if(imgOk(s.logo))return`<image href="${esc(s.logo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" opacity="${op??1}"/>`;const r=Math.min(w,h)/2,cx=x+w/2,cy=y+h/2,pid=`lp${uid}`,gid=`lg${uid}`;
  const ring=`<path id="${pid}" d="M${cx-r*.78},${cy} A${r*.78},${r*.78} 0 1,1 ${cx+r*.78},${cy}" fill="none"/>`;
  const txt=s.name;let fs=r*.2;const arc=Math.PI*r*.78*.92;while(fs>r*.1&&tw(txt,"Arimo",fs,700,r*.03)>arc)fs-=r*.005;
  return`<g opacity="${op??1}"><defs>${ring}<radialGradient id="${gid}" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="${shade(s.c1,25)}"/><stop offset="1" stop-color="${shade(s.c1,-20)}"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${shade(s.c3,-10)}"/><circle cx="${cx}" cy="${cy}" r="${r*.94}" fill="none" stroke="#f6d365" stroke-width="${r*.04}"/>
  <text font-family="Arimo" font-weight="700" font-size="${fs.toFixed(2)}" fill="#ffffff" letter-spacing="${(r*.03).toFixed(2)}"><textPath href="#${pid}" startOffset="50%" text-anchor="middle">${esc(txt)}</textPath></text>
  <circle cx="${cx}" cy="${cy}" r="${r*.6}" fill="#ffffff"/><circle cx="${cx}" cy="${cy}" r="${r*.54}" fill="url(#${gid})"/>
  ${Array.from({length:9},(_,i)=>{const a=Math.PI*(1.1+i*.1);return`<line x1="${cx+Math.cos(a)*r*.12}" y1="${cy-r*.05+Math.sin(a)*r*.12}" x2="${cx+Math.cos(a)*r*.42}" y2="${cy-r*.05+Math.sin(a)*r*.42}" stroke="#ffe08a" stroke-width="${r*.04}"/>`}).join("")}
  <path d="M${cx},${cy+r*.25} C${cx-r*.12},${cy+r*.12} ${cx-r*.3},${cy+r*.1} ${cx-r*.42},${cy+r*.16} L${cx-r*.42},${cy-r*.06} C${cx-r*.3},${cy-r*.12} ${cx-r*.12},${cy-r*.1} ${cx},${cy+r*.02}Z" fill="#ffffff"/>
  <path d="M${cx},${cy+r*.25} C${cx+r*.12},${cy+r*.12} ${cx+r*.3},${cy+r*.1} ${cx+r*.42},${cy+r*.16} L${cx+r*.42},${cy-r*.06} C${cx+r*.3},${cy-r*.12} ${cx+r*.12},${cy-r*.1} ${cx},${cy+r*.02}Z" fill="#f1f3f5"/>
  <path d="M${cx-r*.68},${cy+r*.36} L${cx+r*.68},${cy+r*.36} L${cx+r*.6},${cy+r*.47} L${cx+r*.68},${cy+r*.58} L${cx-r*.68},${cy+r*.58} L${cx-r*.6},${cy+r*.47}Z" fill="#f6d365"/>
  <text x="${cx}" y="${cy+r*.53}" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="${(r*.2).toFixed(2)}" fill="${shade(s.c3,-20)}">${esc(s.short)}</text></g>`}
/* ===================== Q1: real QR codes (byte mode, versions 1-20, error correction M, or L when that saves a size; made here, no internet) ===================== */
const QR_ECM=[0,[10,1,16],[16,1,28],[26,1,44],[18,2,32],[24,2,43],[16,4,27],[18,4,31],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44],[30,1,50,4,51],[22,6,36,2,37],[22,8,37,1,38],[24,4,40,5,41],[24,5,41,5,42],[28,7,45,3,46],[28,10,46,1,47],[26,9,43,4,44],[26,3,44,11,45],[26,3,41,13,42]];
const QR_ECL=[0,[7,1,19],[10,1,34],[15,1,55],[20,1,80],[26,1,108],[18,2,68],[20,2,78],[24,2,97],[30,2,116],[18,2,68,2,69],[20,4,81],[24,2,92,2,93],[26,4,107],[30,3,115,1,116],[22,5,87,1,88],[24,5,98,1,99],[28,1,107,5,108],[30,5,120,1,121],[28,3,113,4,114],[28,3,107,5,108]];
const QR_AL=[0,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90]];
const QR_EXP=new Uint8Array(512),QR_LOG=new Uint8Array(256);(()=>{let x=1;for(let i=0;i<255;i++){QR_EXP[i]=x;QR_LOG[x]=i;x<<=1;if(x&256)x^=0x11d}for(let i=255;i<512;i++)QR_EXP[i]=QR_EXP[i-255]})();
const qrMul=(a,b)=>a&&b?QR_EXP[QR_LOG[a]+QR_LOG[b]]:0;
function qrEC(data,n){let g=[1];for(let i=0;i<n;i++){const ng=new Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){ng[j]^=g[j];ng[j+1]^=qrMul(g[j],QR_EXP[i])}g=ng}
  const r=new Array(n).fill(0);for(const d of data){const f=d^r[0];r.shift();r.push(0);if(f)for(let j=0;j<n;j++)r[j]^=qrMul(g[j+1],f)}return r}
function utf8(t){const out=[];for(const ch of String(t)){let c=ch.codePointAt(0);if(c<128)out.push(c);else if(c<2048)out.push(192|c>>6,128|c&63);else if(c<65536)out.push(224|c>>12,128|c>>6&63,128|c&63);else out.push(240|c>>18,128|c>>12&63,128|c>>6&63,128|c&63)}return out}
const qrCap=(v,L)=>{const e=(L?QR_ECL:QR_ECM)[v];return e[1]*e[2]+(e[3]||0)*(e[4]||0)};
// text -> { n, m (n*n, 1 = dark), v } or null when it is too long for version 20
function qrEncode(text,onlyM){
  const bytes=utf8(text),fits=(v,L)=>4+(v<10?8:16)+8*bytes.length<=8*qrCap(v,L);let v=1,L=false;for(;v<=20;v++){if(fits(v,false))break;if(!onlyM&&fits(v,true)){L=true;break}}if(v>20)return null;
  const cap=qrCap(v,L),bits=[];const put=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push(x>>i&1)};
  put(4,4);put(bytes.length,v<10?8:16);for(const b of bytes)put(b,8);put(0,Math.min(4,8*cap-bits.length));while(bits.length%8)bits.push(0);
  const data=[];for(let i=0;i<bits.length;i+=8){let x=0;for(let j=0;j<8;j++)x=x<<1|bits[i+j];data.push(x)}for(let p=0;data.length<cap;p++)data.push(p%2?0x11:0xec);
  const e=(L?QR_ECL:QR_ECM)[v],blocks=[],ecs=[];let k=0;for(const [cnt,len] of [[e[1],e[2]],[e[3]||0,e[4]||0]])for(let b=0;b<cnt;b++){const d=data.slice(k,k+len);k+=len;blocks.push(d);ecs.push(qrEC(d,e[0]))}
  const words=[];const mx=Math.max(...blocks.map(b=>b.length));for(let i=0;i<mx;i++)for(const b of blocks)if(i<b.length)words.push(b[i]);for(let i=0;i<e[0];i++)for(const c of ecs)words.push(c[i]);
  const n=17+4*v,m=new Uint8Array(n*n),fn=new Uint8Array(n*n);const set=(x,y,d)=>{m[y*n+x]=d?1:0;fn[y*n+x]=1};
  const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=n||y>=n)continue;const d=Math.max(Math.abs(dx),Math.abs(dy));set(x,y,d!==2&&d!==4)}};
  finder(3,3);finder(n-4,3);finder(3,n-4);
  for(let i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const al=QR_AL[v];for(const ay of al)for(const ax of al){if((ax===6&&ay===6)||(ax===6&&ay===al[al.length-1])||(ax===al[al.length-1]&&ay===6))continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(ax+dx,ay+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}
  const fmtBits=mask=>{const d=((L?1:0)<<3)|mask;let r=d<<10;for(let i=14;i>=10;i--)if(r>>i&1)r^=0x537<<(i-10);return((d<<10)|r)^0x5412};   // M = 00, L = 01
  const drawFmt=mask=>{const f=fmtBits(mask);for(let i=0;i<=5;i++)set(8,i,f>>i&1);set(8,7,f>>6&1);set(8,8,f>>7&1);set(7,8,f>>8&1);for(let i=9;i<15;i++)set(14-i,8,f>>i&1);
    for(let i=0;i<8;i++)set(n-1-i,8,f>>i&1);for(let i=8;i<15;i++)set(8,n-15+i,f>>i&1);set(8,n-8,1)};
  drawFmt(0);
  if(v>=7){let r=v<<12;for(let i=17;i>=12;i--)if(r>>i&1)r^=0x1f25<<(i-12);const vb=(v<<12)|r;for(let i=0;i<18;i++){const b=vb>>i&1,a=n-11+i%3,c=Math.floor(i/3);set(a,c,b);set(c,a,b)}}
  let bi=0;const tot=words.length*8;
  for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<n;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?n-1-vert:vert;if(fn[y*n+x])continue;let d=0;if(bi<tot){d=words[bi>>3]>>(7-(bi&7))&1;bi++}m[y*n+x]=d}}
  const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
  const apply=k=>{for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!fn[y*n+x]&&MASKS[k](x,y))m[y*n+x]^=1};
  const penalty=()=>{let p=0;const at=(x,y)=>m[y*n+x];
    for(let pass=0;pass<2;pass++)for(let a=0;a<n;a++){let run=1;for(let b=1;b<n;b++){const c=pass?at(a,b):at(b,a),q=pass?at(a,b-1):at(b-1,a);if(c===q){run++;if(run===5)p+=3;else if(run>5)p++}else run=1}}
    for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){const c=at(x,y);if(c===at(x+1,y)&&c===at(x,y+1)&&c===at(x+1,y+1))p+=3}
    const P1=[1,0,1,1,1,0,1,0,0,0,0],P2=[0,0,0,0,1,0,1,1,1,0,1];for(let a=0;a<n;a++)for(let b=0;b+11<=n;b++)for(const P of [P1,P2]){let h=true,w=true;for(let k=0;k<11;k++){if(at(b+k,a)!==P[k])h=false;if(at(a,b+k)!==P[k])w=false}if(h)p+=40;if(w)p+=40}
    let dark=0;for(let i=0;i<n*n;i++)dark+=m[i];p+=Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;return p};
  let best=0,bp=Infinity;for(let k=0;k<8;k++){apply(k);drawFmt(k);const p=penalty();if(p<bp){bp=p;best=k}apply(k)}
  apply(best);drawFmt(best);return{n,m,v,ecc:L?"L":"M",mask:best}}
const qrCache=new Map();
function qrMatrix(text){if(qrCache.has(text))return qrCache.get(text);const r=qrEncode(text);if(qrCache.size>300)qrCache.clear();qrCache.set(text,r);return r}
/* what a QR holds. hold: auto (the side shows student details -> student + school, else school details) / school / student / id / custom (fields).
   Lines "Label: value"; empty values left out; a student's mobile masked (98765xxxxx) unless qrFull; Aadhaar / PAN / bank / passport-like fields never. */
const QR_HOLDS=["auto","school","student","id","custom"];
const QR_FIELD_RE=/^(brand:(name|addr|tel|mail|web|session)|[a-z][a-z0-9_]{0,39})$/;
const QR_BLOCK=/aadha?a?r|\buid\b|\bpan\b|pan ?(no|card|number)|bank|a\/c|account|ifsc|passport|voter|epic/i;
const QR_PHONE=/phone|mobile|\bmob\b|contact|whatsapp|\bcell\b/i;
const QR_SENSITIVE=/phone|mobile|\bmob\b|contact|whatsapp|\bcell\b|address|addr|dob|birth|father|mother|guardian|parent|blood/i;
const QR_BRAND={"brand:name":["","name"],"brand:addr":["","addr"],"brand:tel":["Ph","tel"],"brand:mail":["","mail"],"brand:web":["","web"],"brand:session":["Session","session"]};
function qrStaff(st){return!!(st&&!st.student_id&&(st.staff_id||st.designation))}
function qrShowsStudent(objs){return(objs||[]).some(o=>o&&!o.hidden&&(o.type==="photo"||o.type==="rows"||(o.type==="text"&&o.text==null&&o.bind&&!String(o.bind).startsWith("brand:"))))}
function qrPreset(hold,staff){
  if(hold==="school")return["brand:name","brand:addr","brand:tel","brand:mail","brand:web"];
  if(hold==="id")return[staff?"staff_id":"student_id"];
  return staff?["name","staff_id","designation","brand:name","brand:tel"]:["name","student_id","class_section","brand:name","brand:tel"]}
const qrMask=v=>{let k=0;return String(v).replace(/\d/g,d=>++k>5?"x":d)};
function qrHoldOf(o,objs){const h=o.qrHold||"auto";return h==="auto"?(qrShowsStudent(objs)?"student":"school"):h}
// -> { text, lines: [{key, label, value, sensitive, masked}], hold }
function qrContent(o,objs,s,st){
  const staff=qrStaff(st),hold=qrHoldOf(o,objs),keys=hold==="custom"?(Array.isArray(o.qrFields)?o.qrFields:[]):qrPreset(hold,staff),lines=[];
  for(const key of keys){
    if(typeof key!=="string"||!QR_FIELD_RE.test(key))continue;
    if(QR_BRAND[key]){const[lab,k]=QR_BRAND[key];const v=String((s&&s[k])||"").trim();if(v)lines.push({key,label:lab,value:v});continue}
    const fname=fieldFor(s,key)||meanLabel(key,s);if(QR_BLOCK.test(key)||QR_BLOCK.test(fname))continue;
    let v=val(s,st||{},key);if(v==null)continue;v=String(v).trim();if(!v)continue;
    const label=key==="name"?"":key==="student_id"||key==="staff_id"?(hold==="id"?"":"ID"):key==="class_section"?"Class":fname;
    const phone=key==="phone"||QR_PHONE.test(fname),masked=phone&&!o.qrFull;
    lines.push({key,label,value:masked?qrMask(v):v,sensitive:key==="phone"||key==="address"||key==="dob"||key==="father_name"||key==="mother_name"||key==="blood_group"||QR_SENSITIVE.test(fname),masked})}
  if(o.qrNote&&String(o.qrNote).trim())lines.push({key:"note",label:"",value:String(o.qrNote).trim().slice(0,120)});
  return{hold,lines,text:lines.map(l=>(l.label?l.label+": ":"")+l.value).join("\n")}}
// the QR drawn in its box: white card-coloured margin as before (0.6 mm round the box), 2 squares of quiet room inside it
function qrDraw(o,objs,s,st,final){
  const c=qrContent(o,objs,s,st),x=o.x,y=o.y,w=o.w,q=c.text?qrMatrix(c.text):null;
  const box=`<rect x="${x-.6}" y="${y-.6}" width="${w+1.2}" height="${w+1.2}" rx=".6" fill="#fff"/>`;
  if(!q){const info={text:c.text,lines:c.lines,hold:c.hold,empty:!c.text,over:!!c.text};
    if(final)return{svg:"",info};
    return{svg:box+`<rect x="${x+.3}" y="${y+.3}" width="${w-.6}" height="${w-.6}" fill="none" stroke="#9aa3ad" stroke-width=".25" stroke-dasharray=".8 .6"/><text x="${x+w/2}" y="${y+w/2+.6}" text-anchor="middle" font-family="Arimo" font-size="${Math.max(1.2,Math.min(2.2,w/7))}" fill="#7b8794">${c.text?"Too much for a QR":"QR: no data"}</text>`,info}}
  const n=q.n,u=w/(n+4);let d="";for(let r=0;r<n;r++){let a=-1;for(let k=0;k<=n;k++){const on=k<n&&q.m[r*n+k];if(on&&a<0)a=k;else if(!on&&a>=0){d+=`M${a} ${r}h${k-a}v1h${a-k}z`;a=-1}}}
  return{svg:box+`<path transform="translate(${+(x+2*u).toFixed(4)} ${+(y+2*u).toFixed(4)}) scale(${+u.toFixed(5)})" d="${d}" fill="#111"/>`,info:{text:c.text,lines:c.lines,hold:c.hold,n,mod:+u.toFixed(3),v:q.v}}}
function render(scene,s,st,opt={}){
  kickFonts(scene.objs);   // I2a: a font the page hasn't got yet starts loading (tiles and previews redraw themselves when it arrives)
  const out=[],info={},defs=[],K=(opt.k||"m")+"_";
  defs.push(`<filter id="${K}sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".25" dy=".35" stdDeviation=".35" flood-color="#000" flood-opacity=".28"/></filter>`);
  // shadow (T1b.3): the standard one, or the object's own colour / distance / direction / blur / transparency
  const SHK=["shadowColor","shadowDist","shadowAngle","shadowBlur","shadowOp"],r3=n=>+(+n).toFixed(3);
  const shUrl=o=>{if(!SHK.some(k=>o[k]!=null))return`url(#${K}sh)`;const id=`${K}sh_${o.id}`,d=o.shadowDist??.43,a=(o.shadowAngle??54)*Math.PI/180;
    defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="${r3(d*Math.cos(a))}" dy="${r3(d*Math.sin(a))}" stdDeviation="${r3(Math.max(0,o.shadowBlur??.35))}" flood-color="${col(o.shadowColor||"#000000",s)}" flood-opacity="${r3(Math.max(0,Math.min(1,o.shadowOp??.28)))}"/></filter>`);return`url(#${id})`};
  const sh=o=>o.shadow?` filter="${shUrl(o)}"`:"";
  // border on shapes (T1b.3)
  const bd=o=>o.stroke&&o.strokeW>0?` stroke="${col(o.stroke,s)}" stroke-width="${o.strokeW}" stroke-linejoin="round"${o.dashed?` stroke-dasharray="${r3(o.strokeW*3)} ${r3(o.strokeW*2)}"`:""}`:"";
  // I2b: a curve in its own box is drawn scaled, so its border is given in the box's units (vector-effect would make it screen pixels: far too thin, and different when printed)
  const bdF=o=>{if(!(o.stroke&&o.strokeW>0))return"";const k=Math.sqrt(Math.abs((o.w/o.vw)*(o.h/o.vh)))||1,r6=n=>+(+n).toFixed(6);return` stroke="${col(o.stroke,s)}" stroke-width="${r6(o.strokeW/k)}" stroke-linejoin="round"${o.dashed?` stroke-dasharray="${r6(o.strokeW*3/k)} ${r6(o.strokeW*2/k)}"`:""}`};
  for(const o of scene.objs){
    if(o.hidden)continue;
    if(opt.final&&o.noPrint)continue;   // T1b.5: shown on screen and proofs, left off final printed cards
    const st0=out.length;
    const op=o.op!=null?` opacity="${o.op}"`:"";const P=f=>paint(f,s,defs,K+o.id+(f===o.fill?"f":"b"));
    if(o.type==="rect"){out.push(`<rect data-id="${o.id}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r||0}" fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
    else if(o.type==="ellipse"){out.push(`<ellipse data-id="${o.id}" cx="${o.cx}" cy="${o.cy}" rx="${o.rx}" ry="${o.ry}" fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:o.cx-o.rx,y:o.cy-o.ry,w:o.rx*2,h:o.ry*2,path:1}}
    else if(o.type==="shape"){out.push(`<path data-id="${o.id}" d="${formPath(o.form,o.x,o.y,o.w,o.h,o.flipX,o.flipY)}" fill-rule="evenodd" fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
    else if(o.type==="image"){const {x,y,w,h}=o,clip=`${K}ci${o.id}`,par=o.imgFit==="stretch"?"none":o.imgFit==="fit"?"xMidYMid meet":"xMidYMid slice";
      const cl=o.shape&&o.shape!=="rect"?`<clipPath id="${clip}">${photoShape(o.shape,x,y,w,h)}</clipPath>`:`<clipPath id="${clip}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`;
      const body=srcOk(o.src)?`<image href="${esc(SRC_ALIAS[o.src]||o.src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${par}"/>`:`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9ecef"/><path d="M${x+w*.2},${y+h*.75} L${x+w*.42},${y+h*.45} L${x+w*.58},${y+h*.62} L${x+w*.68},${y+h*.52} L${x+w*.82},${y+h*.75}Z" fill="#adb5bd"/>`;
      out.push(`<g data-id="${o.id}"${op}${sh(o)}>${cl}<g clip-path="url(#${clip})">${body}</g></g>`);info[o.id]={x,y,w,h,noSrc:!srcOk(o.src),lost:PEND_RE.test(String(o.src))&&!SRC_ALIAS[o.src]}}
    else if(o.type==="path"){const eo=o.evenOdd?` fill-rule="evenodd"`:"";   // I2a: holes (even-odd)
      if(o.vw>0&&o.vh>0&&o.w>0&&o.h>0&&isFinite(o.x)&&isFinite(o.y)){   // I2a: a curve in its own box (moves and resizes like any object); lines keep their mm width
        out.push(`<g data-id="${o.id}"${op}${sh(o)}><path transform="translate(${r3(o.x)} ${r3(o.y)}) scale(${+(o.w/o.vw).toFixed(6)} ${+(o.h/o.vh).toFixed(6)})" d="${o.d}"${eo} fill="${P(o.fill)}"${bdF(o)}/></g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
      else{out.push(`<path data-id="${o.id}" d="${o.d}"${eo} fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:0,y:0,w:scene.w,h:scene.h,path:1}}}
    else if(o.type==="line"){const c=col(o.color,s);out.push(`<g data-id="${o.id}"${op}${sh(o)}><line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${c}" stroke-width="${o.sw}" stroke-linecap="round"/>${o.dots?`<circle cx="${o.x1}" cy="${o.y1}" r="${o.sw*1.6}" fill="${c}"/><circle cx="${o.x2}" cy="${o.y2}" r="${o.sw*1.6}" fill="${c}"/>`:""}</g>`);info[o.id]={x:Math.min(o.x1,o.x2),y:Math.min(o.y1,o.y2)-.5,w:Math.abs(o.x2-o.x1)||1,h:Math.abs(o.y2-o.y1)+1,path:1}}
    else if(o.type==="rays"){const f=P(o.fill);let d="";for(let i=0;i<o.n;i++){const a1=i*2*Math.PI/o.n,a2=a1+Math.PI/o.n*.55;d+=`M${o.cx},${o.cy} L${(o.cx+Math.cos(a1)*o.r).toFixed(2)},${(o.cy+Math.sin(a1)*o.r).toFixed(2)} L${(o.cx+Math.cos(a2)*o.r).toFixed(2)},${(o.cy+Math.sin(a2)*o.r).toFixed(2)}Z`}defs.push(`<radialGradient id="${K}rg${o.id}"><stop offset=".25" stop-color="${col(o.fill,s)}" stop-opacity="1"/><stop offset="1" stop-color="${col(o.fill,s)}" stop-opacity=".15"/></radialGradient>`);out.push(`<path data-id="${o.id}" d="${d}" fill="url(#${K}rg${o.id})"${op}/>`);info[o.id]={x:o.cx-o.r,y:o.cy-o.r,w:o.r*2,h:o.r*2,path:1}}
    else if(o.type==="burst"){let d="";for(let i=0;i<o.n*2;i++){const a=i*Math.PI/o.n-Math.PI/2,r=i%2?o.ri:o.r;d+=(i?"L":"M")+(o.cx+Math.cos(a)*r).toFixed(2)+","+(o.cy+Math.sin(a)*r*.72).toFixed(2)}out.push(`<path data-id="${o.id}" d="${d}Z" fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:o.cx-o.r,y:o.cy-o.r*.72,w:o.r*2,h:o.r*1.44,path:1}}
    else if(o.type==="splash"){const rnd=seeded(o.seed||3);const cx=o.x+o.w/2,cy=o.y+o.h/2;let d="";const N=34;for(let i=0;i<=N;i++){const a=i/N*2*Math.PI;const jag=i%2?.82+rnd()*.12:1+rnd()*.18;const rx=o.w/2*jag*(1+.06*Math.sin(a*3)),ry=o.h/2*jag;d+=(i?"L":"M")+(cx+Math.cos(a)*rx).toFixed(2)+","+(cy+Math.sin(a)*ry).toFixed(2)}for(let k=0;k<4;k++){const sx=cx+(rnd()-.5)*o.w*1.15,sy=cy+(rnd()-.5)*o.h*1.2,sr=.25+rnd()*.35;d+=`M${(sx+sr).toFixed(2)},${sy.toFixed(2)} A${sr.toFixed(2)},${sr.toFixed(2)} 0 1,1 ${(sx-sr).toFixed(2)},${sy.toFixed(2)} A${sr.toFixed(2)},${sr.toFixed(2)} 0 1,1 ${(sx+sr).toFixed(2)},${sy.toFixed(2)}`}out.push(`<path data-id="${o.id}" d="${d}Z" fill="${P(o.fill)}"${bd(o)}${op}${sh(o)}/>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
    else if(o.type==="icon"){const c=col(o.color,s);out.push(`<g data-id="${o.id}"${op}${sh(o)}>${o.ring?`<circle cx="${o.x+o.s/2}" cy="${o.y+o.s/2}" r="${o.s/2}" fill="${c}"/>`+icon(o.kind,o.x+o.s*.15,o.y+o.s*.15,o.s*.7,col("@c1",s)):icon(o.kind,o.x,o.y,o.s,c)}</g>`);info[o.id]={x:o.x,y:o.y,w:o.s,h:o.s}}
    else if(o.type==="logo"){out.push(`<g data-id="${o.id}"${sh(o)}>${logoArt(s,o.x,o.y,o.w,o.h,o.op,K+o.id)}</g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
    else if(o.type==="qr"){const q=qrDraw(o,scene.objs,s,st||{},!!opt.final);out.push(`<g data-id="${o.id}"${op}${sh(o)}>${q.svg}</g>`);info[o.id]={x:o.x-.6,y:o.y-.6,w:o.w+1.2,h:o.w+1.2,qr:q.info}}   // Q1: a real QR
    else if(o.type==="sign"){
      // the word under the signature (T1b.4): own text ("" = none), colour, size, font, weight, italic; defaults as before
      const cust=o.color!=null||o.size!=null||o.font!=null||o.weight!=null||o.italic!=null,dflt=o.label==null||o.label===undefined;
      const lt=dflt?"Principal":o.label,lf=o.font||(o.label&&!cust?"Arimo":dflt?"Tinos":"Arimo"),lw=o.weight||700,ls2=o.size||(o.label&&!cust?1.6:dflt?2.5:1.6);
      const lc=o.color!=null?col(o.color,s):(o.label&&!dflt?col("@c1-20",s):"#3b2bb5"),li=o.italic!=null?o.italic:dflt;
      const lab=lt?`<text x="${o.x+o.w}" y="${o.y+o.h}" font-family="${lf}"${li?` font-style="italic"`:""} font-weight="${lw}" font-size="${ls2}" fill="${lc}" text-anchor="end">${esc(lt)}</text>`:"";
      if(imgOk(s.signUrl)){out.push(`<g data-id="${o.id}"${op}${sh(o)}><image href="${esc(s.signUrl)}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h*.72}" preserveAspectRatio="xMidYMid meet"/>${lab}</g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}
      else if(!s.sign){out.push(`<g data-id="${o.id}"${op}><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h*.62}" rx=".5" fill="#fff5f5" stroke="#e03131" stroke-dasharray=".6 .5" stroke-width=".22"/><text x="${o.x+o.w/2}" y="${o.y+o.h*.38}" font-size="1.5" text-anchor="middle" fill="#e03131" font-family="Arimo" font-weight="700">signature missing</text>${lab}</g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h,flag:"Signature not uploaded for this school"}}
      else{const x=o.x+o.w*.12,y=o.y+o.h*.55,k=o.w/14;out.push(`<g data-id="${o.id}"${op}${sh(o)}><path d="M${x},${y} c${.8*k},${-2.6*k} ${1.6*k},${-3.4*k} ${2*k},${-2.2*k} c${.4*k},${1.2*k} ${-.6*k},${2.8*k} ${-.9*k},${2.6*k} c${-.2*k},${-.4*k} ${.6*k},${-2.8*k} ${2*k},${-2.9*k} c${1*k},0 ${.4*k},${1.8*k} ${1*k},${1.9*k} c${.6*k},${.1*k} ${1.2*k},${-1.6*k} ${1.8*k},${-1.5*k} c${.5*k},${.1*k} ${.2*k},${1.3*k} ${.8*k},${1.3*k} c${.8*k},0 ${1.6*k},${-1.2*k} ${3.2*k},${-1.6*k}" fill="none" stroke="#1d2a7a" stroke-width="${.32*k}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x+1.2*k},${y+.9*k} c${2.5*k},${-.6*k} ${5*k},${-.9*k} ${8*k},${-1.1*k}" fill="none" stroke="#1d2a7a" stroke-width="${.22*k}" stroke-linecap="round"/>${lab}</g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h}}}
    else if(o.type==="photo"){
      const {x,y,w,h}=o,clip=`${K}cp${o.id}`;const shp=photoShape(o.shape,x,y,w,h);
      const rc=col(o.ringColor,s);const dsh=o.dashed&&o.ring?` stroke-dasharray="${r3(o.ring*3)} ${r3(o.ring*2)}"`:"";const ring=!o.ring?"":o.ring2?shp.replace("/>",` fill="none" stroke="${rc}" stroke-width="${+(o.ring*3).toFixed(3)}" stroke-linejoin="round"/>`)+shp.replace("/>",` fill="none" stroke="#ffffff" stroke-width="${o.ring}" stroke-linejoin="round"/>`):shp.replace("/>",` fill="none" stroke="${rc}" stroke-width="${o.ring}" stroke-linejoin="round"${dsh}/>`);
      // photo from (T1b.5): the student's photo (Photos page) or a school field that holds a picture link
      const fromF=o.bind&&o.bind.startsWith("f_"),pu=fromF?String(st["img_"+o.bind]||st[o.bind]||""):st.photoUrl,has=imgOk(pu)||(!fromF&&st.photo&&st.photoUrl===undefined);
      // no photo: the student ID in the box (the photo's file name), printed unless set to "don't print"
      const showId=!has&&!opt.names&&st.student_id&&!(opt.final&&o.emptyId==="noprint"),idfs=r3(Math.max(1.4,Math.min(w*.17,h*.12,3.4)));
      const idTxt=opt.names&&!has?`<text x="${r3(x+w/2)}" y="${r3(y+h*.88)}" font-family="Arimo" font-weight="700" font-size="${idfs}" fill="#495057" text-anchor="middle">{Photo}</text>`:showId?`<rect x="${r3(x+w*.08)}" y="${r3(y+h*.78)}" width="${r3(w*.84)}" height="${r3(idfs*1.45)}" rx="${r3(idfs*.3)}" fill="#ffffff" opacity=".9"/><text x="${r3(x+w/2)}" y="${r3(y+h*.78+idfs*1.08)}" font-family="Arimo" font-weight="700" font-size="${idfs}" fill="#212529" text-anchor="middle">${esc(st.student_id)}</text>`:"";
      out.push(`<g data-id="${o.id}"${op}${sh(o)}><clipPath id="${clip}">${shp}</clipPath><g clip-path="url(#${clip})">${imgOk(pu)?`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9ecef"/><image href="${esc(pu)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`:photoArt(fromF||st.photoUrl===""?0:st.photo,x,y,w,h,K+o.id)}${idTxt}</g>${ring}</g>`);info[o.id]={x,y,w,h,flag:has?"":"No photo"}
    }
    else if(o.type==="text"){
      if(o.showIf){const sv=val(s,st,o.showIf);if(sv===null){info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h,skipped:1};continue}}
      let t=o.text!=null?o.text:o.bind&&o.bind.startsWith("brand:")?(s[o.bind.slice(6)]||""):val(s,st,o.bind);const miss=t===null;if(miss)t="";
      const asName=!!(opt.names&&o.text==null&&o.bind&&!o.bind.startsWith("brand:"));if(asName)t="{"+(fieldFor(s,o.bind)||meanLabel(o.bind,s))+"}";const empty=!miss&&!t&&o.text==null&&!!o.bind&&!o.bind.startsWith("brand:");
      t=(o.prefix&&t?o.prefix:"")+t;if(o.upper&&!asName)t=t.toUpperCase();
      if(o.repeat&&t){const one=t+" • ";let r2=one;let guard=0;while(tw(r2+one,o.font,o.size,o.weight,o.ls||0)*((o.stretch||100)/100)<=o.w-.4&&guard++<400)r2+=one;t=r2.replace(/ • $/,"")}   // security line (T1b.4)
      const st2=(o.stretch||100)/100,ls=o.ls||0;let fs=o.size,ok=true;const pad=o.badge?2.4:o.bullet?2.4:.4;
      const width=()=>tw(t,o.font,fs,o.weight,ls)*st2;
      if(o.fit&&width()>o.w-pad){const min=o.size*o.fit;while(fs>min&&width()>o.w-pad)fs=Math.max(min,fs-0.05);ok=width()<=o.w-pad}else ok=width()<=o.w+0.01||!t;
      let ax=o.align==="c"?o.x+o.w/2:o.align==="r"?o.x+o.w:o.x;const anc=o.align==="c"?"middle":o.align==="r"?"end":"start";
      let tl=[t];if(!ok&&o.lines>1){let f2=o.size;const min=o.size*(o.fit||1);for(;;){tl=wrap(t,(o.w-pad)/st2,o.font,f2,o.weight);if((tl.length<=o.lines&&tl.every(l=>tw(l,o.font,f2,o.weight,ls)*st2<=o.w-pad))||f2<=min)break;f2=Math.max(min,f2-.05)}fs=f2;ok=tl.length<=o.lines&&tl.every(l=>tw(l,o.font,fs,o.weight,ls)*st2<=o.w-pad);tl=tl.slice(0,o.lines)}
      const lhT=fs*1.12,by=o.y+o.h/2+fs*.35-(tl.length-1)*lhT/2;let g="";
      if(o.badge&&t){const bw=Math.min(o.w,width()+3.2);const bx=o.align==="c"?o.x+(o.w-bw)/2:o.align==="r"?o.x+o.w-bw:o.x;if(o.align==="l")ax+=1.6;g+=`<rect x="${bx}" y="${o.y}" width="${bw}" height="${o.h}" rx="${o.h/2}" fill="${paint(o.badge,s,defs,K+o.id+"b")}"${o.shadow!==0?` filter="url(#${K}sh)"`:""}/>`}
      if(o.bullet){g+=`<circle cx="${o.x+1}" cy="${o.y+o.h/2}" r="${fs*.42}" fill="${col(o.bullet,s)}"/><path d="M${o.x+.55},${o.y+o.h/2} l.35,.35 l.65,-.7" fill="none" stroke="#fff" stroke-width=".22" stroke-linecap="round"/>`;ax+=2.4}
      const ol=o.outline?` stroke="${col(o.outlineColor||"#000",s)}" stroke-width="${o.outline}" paint-order="stroke" stroke-linejoin="round"`:"";
      const lsA=ls?` letter-spacing="${ls}"`:"";const it=o.italic?` font-style="italic"`:"";
      const tf=sh(o);
      g+=`<text x="${(ax/st2).toFixed(3)}" y="${by.toFixed(3)}" transform="scale(${st2},1)" font-family="${o.font}" font-weight="${o.weight}" font-size="${fs.toFixed(2)}" fill="${col(o.color,s)}" text-anchor="${anc}"${ol}${lsA}${it}${tf}>${tl.length>1?tl.map((l,i)=>`<tspan x="${(ax/st2).toFixed(3)}" dy="${i?lhT.toFixed(3):0}">${esc(l)}</tspan>`).join(""):esc(t)}</text>`;
      out.push(`<g data-id="${o.id}"${op}>${g}</g>`);
      info[o.id]={x:o.x,y:o.y,w:o.w,h:o.h,shrunk:fs<o.size-0.01?Math.round(fs/o.size*100):0,cut:!ok,miss,empty,size:fs,txt:t}
    }
    else if(o.type==="rows"){
      let sz=o.size,res=rowsAt(o,s,st,sz,opt.names);
      if(o.maxH){const min=o.size*(o.fitMin||.8);while(res.h>o.maxH&&sz>min){sz=Math.max(min,sz-.04);res=rowsAt(o,s,st,sz,opt.names)}}
      out.push(`<g data-id="${o.id}"${op}${sh(o)}>${res.svg}</g>`);info[o.id]={x:o.x,y:o.y,w:o.w,h:Math.max(3,o.maxH?Math.max(res.h,Math.min(o.maxH,res.h)):res.h),hidden:res.hidden,missing:res.missing,empty:res.emptyBoxes,cut:res.cut,over:o.maxH&&res.h>o.maxH+.05,shrunk:sz<o.size-.01?Math.round(sz/o.size*100):0}
    }
    // rotation (T1b.4): around the middle of the object's box
    // I2a: slant (skewX, degrees) around the same middle, after the rotation
    if((o.rot||o.skew)&&out.length>st0&&info[o.id]){const i=info[o.id],cx=r3(i.x+i.w/2),cy=r3(i.y+i.h/2),k=Math.max(-80,Math.min(80,+o.skew||0));
      const tr=k?` transform="translate(${cx} ${cy})${o.rot?` rotate(${r3(o.rot)})`:""} skewX(${r3(k)}) translate(${r3(-cx)} ${r3(-cy)})"`:` transform="rotate(${r3(o.rot)} ${cx} ${cy})"`;
      if(out.length-st0===1)out[st0]=out[st0].replace(/^<(\w+) data-id="([^"]+)"/,(m,t,id)=>`<${t} data-id="${id}"${tr}`);else{const seg=out.splice(st0);out.push(`<g${tr}>${seg.join("")}</g>`)}}
    // I2a: cut to a curve (clipD in the object's box, 0-1000 across and down); it does not turn with the object
    if(o.clipD&&out.length>st0&&info[o.id]){const i=info[o.id],cid=`${K}cl${o.id}`;
      defs.push(`<clipPath id="${cid}"><path transform="translate(${r3(i.x)} ${r3(i.y)}) scale(${+(i.w/1000).toFixed(6)} ${+(i.h/1000).toFixed(6)})" d="${o.clipD}"${o.clipEO?` clip-rule="evenodd"`:""}/></clipPath>`);
      const seg=out.splice(st0);out.push(`<g clip-path="url(#${cid})">${seg.join("")}</g>`)}
  }
  if(opt.edit){const HIT={text:1,rows:1,sign:1,line:1,icon:1,logo:1,qr:1};
    for(let n=0;n<out.length;n++){const m=/^<g data-id="([^"]+)"[^>]*>/.exec(out[n]);if(!m)continue;const o=scene.objs.find(q=>q.id===m[1]),i=info[m[1]];
      if(o&&HIT[o.type]&&i&&isFinite(i.x+i.y+i.w+i.h))out[n]=out[n].replace(m[0],m[0]+`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="transparent" pointer-events="all"/>`)}}
  return{svg:`<defs>${defs.join("")}</defs>`+out.join(""),info}
}
function rowsAt(o0,s,st,size,names){const o=Object.assign({},o0,{size});
    {
      const lh=o.size*1.34;let y=o.y;const g=[],bg=[];const hidden=[],missing=[],cutL=[],emptyBoxes=[];let n=0;
      const lf=o.labelFont||o.font;
      for(const m of o.rows){
        let v=val(s,st,m);if(names&&v!==null)v="{"+(fieldFor(s,m)||meanLabel(m,s))+"}";
        if(v===null){hidden.push(meanLabel(m,s));continue}
        if(!v)missing.push(meanLabel(m,s));const rowY=y;
        let label=o.labels&&o.labels[m]!=null?o.labels[m]:meanLabel(m,s);let value=(o.upper&&!names?String(v).toUpperCase():String(v));
        if(m==="transport"&&v)value=/^y/i.test(v)?"YES":"NO";
        const vf=o.font,lc=col(o.labelColor,s),vc=col(o.valueColor,s),lw8=o.labelBold?700:400;
        let lx=o.x,vx,lines,lineX0,bar=o.style==="bar";
        if(o.style==="icon"){g.push(`<rect x="${lx}" y="${y-.05}" width="${o.size*1.2}" height="${o.size*1.2}" rx=".35" fill="${col("@c1",s)}"/>`+icon(m,lx+.08,y+.05,o.size*1.05,"#fff"));lx+=o.size*1.6}
        if(bar)lx=o.x+3.6;
        if(o.layout==="above"){g.push(`<text x="${lx}" y="${y+o.size*.8}" font-family="${lf}" font-size="${o.size*.75}" fill="${lc}" font-weight="700">${esc(label)}</text>`);y+=o.size*.95;vx=lx;lines=wrap(value,o.x+o.w-lx,vf,o.size,400);lineX0=vx}
        else if(o.layout==="inline"||!label){const pre=label?label+": ":"";const pw=pre?tw(pre,lf,o.size,700):0;if(pre)g.push(`<text x="${lx}" y="${y+o.size*.85}" font-family="${lf}" font-size="${o.size}" fill="${lc}" font-weight="700">${esc(pre)}</text>`);vx=lx+pw;lines=wrap(value,o.x+o.w-vx-(bar?1:0),vf,o.size,400);lineX0=o.hang?vx:lx}
        else{const lw=o.labelW;if(o.layout==="colon"){g.push(`<text x="${lx+lw}" y="${y+o.size*.85}" text-anchor="end" font-family="${lf}" font-size="${o.size}" fill="${lc}" font-weight="${lw8}">${esc(label)}:</text>`);vx=lx+lw+0.9}else{g.push(`<text x="${lx}" y="${y+o.size*.85}" font-family="${lf}" font-size="${o.size*.92}" fill="${lc}" font-weight="${lw8}">${esc(label)}</text><text x="${lx+lw}" y="${y+o.size*.85}" font-family="${vf}" font-size="${o.size}" fill="${lc}" font-weight="700">:</text>`);vx=lx+lw+1}lines=wrap(value,o.x+o.w-vx,vf,o.size,o.valueBold?700:400);lineX0=o.hang?vx:lx}
        const cut=lines.length>o.lines;lines=lines.slice(0,o.lines);
        if(bar){const hh=Math.max(1,lines.length)*lh+.9;const tones=[col("@c3-25",s),col("@c1",s),col("@c3",s),col("@mix:c2:c3:.45",s),col("@c3-40",s)];const bc=tones[n%tones.length];bg.push(`<rect x="${o.x}" y="${y-.45}" width="${o.w}" height="${hh}" rx="${Math.min(1.2,hh/2)}" fill="${bc}"/><rect x="${o.x}" y="${y-.45}" width="${o.w}" height="${hh*.45}" rx="${Math.min(1.2,hh/2)}" fill="#ffffff" opacity=".10"/>`);g.push(`<circle cx="${o.x+1.75}" cy="${y-.45+hh/2}" r="${Math.min(1.25,hh/2-.15)}" fill="#ffffff"/>`+icon(m,o.x+.85,y-.45+hh/2-.9,1.8,bc))}
        lines.forEach((ln,i)=>g.push(`<text x="${i?lineX0:vx}" y="${y+o.size*.85+i*lh}" font-family="${vf}" font-size="${o.size}" fill="${vc}" font-weight="${o.valueBold?700:400}">${esc(ln)}${i===lines.length-1&&cut?"…":""}</text>`));
        y+=Math.max(1,lines.length)*lh;if(!v)emptyBoxes.push({x:o.x,y:rowY-.3,w:o.w,h:y-rowY+.3,m});
        if(o.sep==="dotted")g.push(`<line x1="${o.x}" y1="${y-.1}" x2="${o.x+o.w}" y2="${y-.1}" stroke="${col("@c1",s)}" stroke-width=".22" stroke-dasharray=".22 .45" stroke-linecap="round"/>`);
        y+=bar?1.35:o.sep==="dotted"?.65:.35;if(cut)cutL.push(meanLabel(m,s));n++;
      }
      return{svg:bg.join("")+g.join(""),h:y-o.y,hidden,missing,cut:cutL,emptyBoxes}
    }
}
function cardSVG(scene,s,st,px,k){const r=render(scene,s,st,{k:k||("c"+Math.random().toString(36).slice(2,7))});return`<svg viewBox="0 0 ${scene.w} ${scene.h}" width="${px}" height="${(px*scene.h/scene.w).toFixed(1)}" style="border-radius:${(px/54*2.6).toFixed(1)}px;background:#fff;box-shadow:0 2px 10px #0003;display:block" role="img" aria-label="Card preview">${r.svg}</svg>`}

/* ===================== fonts per design (I2a) ===================== */
const fontsKicked=new Set(FONT_BASE);
function kickFonts(objs){if(typeof document==="undefined"||!Array.isArray(objs))return;const need=[];for(const o of objs)for(const f of [o&&o.font,o&&o.labelFont])if(typeof f==="string"&&!fontsKicked.has(f)&&has(FONT_SPEC,f)){fontsKicked.add(f);need.push(f)}if(need.length)loadFonts(need)}
const GF="https://fonts.googleapis.com/css2?";
function fontUrl(list){const fs=[...new Set(list||[])].filter(f=>has(FONT_SPEC,f));return fs.length?GF+fs.map(f=>"family="+FONT_SPEC[f]).join("&")+"&display=swap":""}
// the fonts a design draws with (both sides), plus the ones the engine itself uses
function fontsUsed(d){const set=new Set(["Arimo","Oswald"]);if(d)for(const side of ["front","back"])for(const o of (Array.isArray(d[side])?d[side]:[])){if(o&&typeof o.font==="string")set.add(o.font);if(o&&typeof o.labelFont==="string")set.add(o.labelFont)}
  return [...set].filter(f=>has(FONT_SPEC,f))}
// adds a font link for each font the page doesn't ask for yet, then waits (at most ms) until they can be measured; resolves the number added
function loadFonts(list,ms){const doc=typeof document!=="undefined"?document:null;if(!doc||!doc.head)return Promise.resolve(0);let n=0;const fs=[...new Set(list||[])].filter(f=>has(FONT_SPEC,f));
  const links=[...doc.querySelectorAll('link[href*="fonts.googleapis.com/css2"]')].map(l=>l.getAttribute("href")||"");
  for(const f of fs){const fam="family="+FONT_SPEC[f].split(":")[0];if(links.some(h=>h.includes(fam+":")||h.includes(fam+"&")||h.endsWith(fam)))continue;
    if(doc.querySelector(`link[data-tb2-font="${f}"]`))continue;const l=doc.createElement("link");l.rel="stylesheet";l.href=fontUrl([f]);l.setAttribute("data-tb2-font",f);doc.head.appendChild(l);n++}
  if(!doc.fonts||!doc.fonts.load)return Promise.resolve(n);
  // I2b: a font's faces exist only once its stylesheet has arrived; asking before that answers "nothing" at once, so wait for them first (polled, within ms)
  const known=f=>{let k=false;try{doc.fonts.forEach(x=>{if(String(x.family).replace(/^["']|["']$/g,"")===f)k=true})}catch(e){k=true}return k},t0=Date.now();
  const all=Promise.all(fs.map(f=>new Promise(res=>{const tx=(FONT_SCRIPTS[f]||"l").split("").map(c=>SCRIPT_TEST[c]).join("");   // I2b: each writing it has, so Urdu-only parts load too
    const go=()=>Promise.all([doc.fonts.load(`400 10px "${f}"`,tx),doc.fonts.load(`700 10px "${f}"`,tx)]).catch(()=>null).then(res);
    if(typeof doc.fonts.forEach!=="function"||known(f))return go();
    const iv=setInterval(()=>{if(known(f)||Date.now()-t0>(ms||6000)){clearInterval(iv);go()}},100)})));
  return Promise.race([all,new Promise(r=>setTimeout(r,ms||6000))]).then(()=>n)}
// I2b: fonts that did not arrive (no face of the family has loaded): drawing them would silently use another font
function fontsFailed(list){const doc=typeof document!=="undefined"?document:null;if(!doc||!doc.fonts||typeof doc.fonts.forEach!=="function")return [];
  const ok=new Set();doc.fonts.forEach(f=>{if(f.status==="loaded")ok.add(String(f.family).replace(/^["']|["']$/g,""))});
  return [...new Set(list||[])].filter(f=>has(FONT_SPEC,f)&&!ok.has(f))}
// the fonts as CSS with the files inside (for pictures / PDFs made from the SVG): only Latin, Devanagari and Arabic parts
const fontCssCache=new Map();
function fontCssInline(list,fetchFn){return fontCssReport(list,fetchFn).then(r=>r.css)}
// I2b: the same, saying which fonts could not be put inside ({css, missing}) so a PDF never silently uses another font
function fontCssReport(list,fetchFn){const F=fetchFn||(typeof fetch!=="undefined"?fetch:null);const fs=[...new Set(list||[])].filter(f=>has(FONT_SPEC,f));if(!F)return Promise.resolve({css:"",missing:fs});
  const b64=buf=>{const u=new Uint8Array(buf);let t="";for(let i=0;i<u.length;i+=0x8000)t+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(t)};
  const one=f=>{if(!fontCssCache.has(f))fontCssCache.set(f,(async()=>{const css=await (await F(fontUrl([f]))).text();
      const blocks=css.split("@font-face").slice(1).map(b=>"@font-face"+b.slice(0,b.indexOf("}")+1)).filter(b=>!/unicode-range/.test(b)||/unicode-range:[^;]*(U\+0000-00FF|U\+0900|U\+0600|U\+0750|U\+FB50|U\+FE70)/i.test(b));
      const parts=await Promise.all(blocks.map(async b=>{const m=/url\(([^)]+)\)/.exec(b);if(!m)return"";const res=await F(m[1].replace(/["']/g,""));const buf=await res.arrayBuffer();
        const t=(res.headers&&res.headers.get&&res.headers.get("content-type"))||"font/woff2";return b.replace(m[0],`url(data:${t};base64,${b64(buf)})`)}));
      return parts.join("")})().catch(e=>{fontCssCache.delete(f);throw e}));return fontCssCache.get(f)};
  return Promise.all(fs.map(f=>one(f).then(c=>({f,c:c||""}),()=>({f,c:null})))).then(a=>({css:a.map(x=>x.c||"").join(""),missing:a.filter(x=>x.c===null||!/@font-face/.test(x.c)).map(x=>x.f)}))}
window.TB2=Object.freeze({qrEncode,qrMatrix,qrContent,qrHoldOf,qrShowsStudent,qrStaff,QR_HOLDS,QR_SENSITIVE,QR_BLOCK,QR_PHONE,PEND_RE,setSrcAlias,FONT_SCRIPTS,textScripts,fontLacks,fontsFailed,fontCssReport,FONT_BASE,FONT_SPEC,FONT_LIKE,FONT_GROUPS,fontUrl,fontsUsed,loadFonts,fontCssInline,FORMS,formPath,SRC_RE,THEMES,COLOR_KEYS,photoShape,guessField,meanLabel,MEAN,MEANINGS,SYN,SAMPLE_SCHOOLS,SAMPLES,SAMPLES_STAFF,normF,imgOk,hex2rgb,FONTS,fieldFor,val,col,shade,esc,render,cardSVG,validate,starter,STARTERS,tw});
})();
