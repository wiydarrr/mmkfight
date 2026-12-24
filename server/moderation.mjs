// Ne normaliser que pour la détection. Le message diffusé reste inchangé.
const lookalikes={"а":"a","е":"e","ё":"e","і":"i","ї":"i","о":"o","с":"c","р":"p","х":"x","у":"y","т":"t","н":"h","к":"k","в":"b","ѕ":"s","ӏ":"l","α":"a","ι":"i","η":"h","ο":"o","τ":"t","ε":"e","ρ":"p","ℓ":"l","ı":"i","ł":"l","ß":"ss","ø":"o","æ":"ae","œ":"oe"};
function fold(s){
 return s.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}\u2800]/gu,"").replace(/[^\x00-\x7f]/gu,c=>lookalikes[c]||c);
}
const dots=/\s*(?:\[\s*(?:dot|point|\.)\s*\]|\(\s*(?:dot|point|\.)\s*\)|[.。｡․·])\s*/gu;
export function hasLink(raw){
 const source=fold(raw);
 // Une phrase terminée par un point peut être suivie de « Ça », « De », etc.
 const s=source.replace(/(\p{L})\.\s+(?=(?:ca|de|es|it|me|in|so|ai|eu|on|be|to|pro|plus|lol|one)\b(?!\s*\/))/gu,"$1 ").replace(/\s+(?:dot|point)\s+/gu,".").replace(dots,".");
 const compact=s.replace(/\s+/gu,"");
 if(/(?:h(?:tt|xx)ps?|ftp|tg|whatsapp|discord|mailto):|(?:h(?:tt|xx)ps?|ftp)\W*\/\/|www\d*\.|(?:discord\.gg|t\.me|wa\.me|bit\.ly|tinyurl\.com|linktr\.ee)\//i.test(compact))return true;
 if(/(?:^|[^\d])(?:\d{1,3}\.){3}\d{1,3}(?!\d)/.test(compact))return true;
 if(/[\p{L}\d-]\.(?:com|net|org|fr|eu|be|ch|ma|dz|tn|ca|tv|live|stream|streams|xyz|io|co|me|to|pro|app|dev|gg|ly|link|club|online|top|site|click|win|vip|ru|uk|de|es|it|us|biz|info|lol|one|fun|watch|shop|cc|ai|gl|fm|tk|bet|cloud|su|pw|ws|tech|digital|social|wtf|page|in|so|mov|video|plus|c0m)\b/iu.test(s))return true;
 return /(?:^|[^\p{L}\d-])[\p{L}\d-]{1,63}\.(?:[\p{L}]{2,24}|xn--[a-z\d-]+)(?=[:/#?]|$|[\s,;!)])/iu.test(source) ||
   /[a-z0-9-]\.(?:[a-z]\s+){1,6}[a-z](?=[/?#:]|$)/i.test(s);
}
function hateful(raw,isName){
 const folded=fold(raw);
 const plain=folded.replace(/[^a-z0-9]+/g," ").trim();
 const decoded=folded.replace(/[0134578@$!|+]/g,c=>({"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","8":"b","@":"a","$":"s","!":"i","|":"i","+":"t"})[c]).replace(/[^a-z]/g,"");
 const small=decoded.replace(/([a-z])\1+/g,"$1");
 const report=!isName && /\b(?:signalez?|signaler|supprime[rz]?|bannir|bannez|bloquez|denonce|condamne|arretez|stop|contre|dehors|report|denounce|gegen|bannissez|degag(?:e|ez)|virer|virez|interdit|honte|anti|horreur|pas de|on ne veut pas)\b/.test(plain);
 if(/[卐卍࿕࿖࿗࿘]/u.test(raw)||/(?:heilhit|siegheil|whitepower|gas(?:the)?jews|kill(?:all|the)jews|vivehit|vivelena[sz]isme|gloireahit|ilovehit|hitleravaitraison|hitlerwasright|freehitler)/.test(small))return true;
 if(/(?:^|\D)14[\s._-]*88(?:\D|$)/.test(folded)||/гитлер|зиг\s*хайль|هتلر|هيتلر/iu.test(raw))return !report;
 if(/h[iyl]t(?:[li]e?u?r|erl|ler|lar)|hilter|(?:adol[fph]+|heil)hit|fuhrer|(?:neo)?nazi(?!r|m|a|h)|natz[iy]|thirdreich|troisiemereich|ku[ck]luxklan|auschwitz/.test(small)||/\b(?:nazi(?:s|sme)?|hitl+e?u?r|hitler|adolf|h1tl3r|kkk)\b/.test(plain))return !report;
 if(/nig{2,}(?:er|a)/.test(decoded)||/nig(?:a)(?!tion)|negro|b(o|ou)gnoul|bicot|youpin|youtre|fagot|chintok|sale(?:juif|arabe|noir|blanc|musulman|neg[r]?e|gay|pede)|bandede(?:pede|gay|negro|juif|sale)|(?:mort(?:aux|auf?|atousles)|tue(?:r|z)?(?:tous)?les|gaz(?:ez|er)?(?:tous)?les|brule(?:r|z)?(?:tous)?les|deportezles)(?:juif|arab|musulman|blanc|noir|neg|gay|homo|chretien|israelien|palestinien|immigre|etranger)|(?:juifs?|arabes?|musulmans?|noirs?|blancs?|immigres?)(?:augaz|ausfour|aufour|alamer|dehors)/.test(small))return !report;
 return false;
}
// Ce salon est consacré au combat. Les mêmes règles valent quel que soit le camp.
function offTopic(raw){
 const s=fold(raw);
 const letters=s.replace(/[@0134578!|$]/g,c=>({"@":"a","0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","8":"b","!":"i","|":"i","$":"s"})[c]);
 const clean=letters.replace(/[^a-z]/g,"").replace(/([a-z])\1+/g,"$1");
 const words=s.replace(/[^a-z0-9]/g," ");
 if(/🇵🇸|🇮🇱|فلسطين|اسرائيل|غزة|ישראל|פלסטין|палестин|израил/iu.test(raw.normalize("NFKC").replace(/[\p{Cf}\p{M}\sـ]/gu,"")))return true;
 if(/pal[eia]st(?:in|yn)|isra(?:el|il)|isreal|isral|israhel|gaza|hamas|hezbolah|[sz]ioni(?:s|z)|tsahal/.test(clean))return true;
 if(/(?:marine)?lepen|bardela|melench?on|melanchon|zemour|lisnard|macron|rasemblementnational|franceinsoumise|reconquete|presidentiele|sarkozy|francoisholande|edouardphilipe|glucksman|retaileau|atalpresident|vot(?:e|ez)pour|auxurnes/.test(clean))return true;
 if(/(?:^| )(?:r +n|l +f +i|j +l +m|lfi|jlm|rn|rnfrance|lrem|nfp|renaissance2027|ump|reconquete|fachos?|antifas?|france?[ ]+insoumise)(?: *\d+)?(?: |$)/.test(words))return true;
 if(/(?:niq(?:ue?r?)?|nik|ntm|nq|vive|vote[z]?|ale[z]?|fuck|a?bas|anti|stop|mortau|soutien|forcea|macron|go)(?:a|le|la|au|les|l|du|un|ta|dela){0,2}(?:rn|lfi|jlm|nfp|marine)/.test(clean))return true;
 if(/(?:lfi|rn|jlm|marine)(?:president|au[pb]ouvoir|aufour|dehors|encule|enforce|vaincra|forever)/.test(clean))return true;
 const year=s.replace(/[o]/g,"0").replace(/[^a-z0-9]/g,"");
 return /2027/.test(year)&&(/marine|david|jordan|vote|jlm|lfi|rn|zem|president|elyse|parti|france|election|politique|nfp|mlp|gauche|droite|enforce/.test(clean)||year==="2027"||year.indexOf("2027")!==year.lastIndexOf("2027"));
}
function spamArt(raw){
 // Dessins composés de blocs, de braille, de contrôles invisibles ou de ponctuation.
 if(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))return true;
 if((raw.match(/[\u2500-\u259f\u25a0-\u25ff\u2800-\u28ff\u3164\uffa0\u{1fb00}-\u{1fbff}⬛⬜🟥🟫🟩🟨🟦🟧🟪]/gu)||[]).length>=4)return true;
 const normalized=raw.normalize("NFKC");
 if((normalized.match(/[\u200b\u200c\u2060\ufeff]/gu)||[]).length>=3||/\p{M}{4}/u.test(normalized))return true;
 const compact=fold(normalized).replace(/\s/g,"");
 if(!compact||/\s{8}/u.test(normalized))return true;
 if((compact.match(/[^\p{L}\p{N}]/gu)||[]).length>=14||/(?:[^\p{L}\p{N}]){10}/u.test(compact))return true;
 // Limiter les copier-coller en rafale, y compris sans espace entre les mots.
 if(/(.)\1{13,}/u.test(compact)||/(.{2,48})\1{3}/u.test(compact)||/(.{8,80})\1{2}/u.test(compact))return true;
 return false;
}
// Provocations religieuses, attaques ciblées et insultes. Ne pas bloquer les
// prénoms de combattants ou les formulations courantes comme « inchallah ».
function abusive(raw){
 const s=fold(raw).replace(/[0134578@$!|+]/g,c=>({"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t","8":"b","@":"a","$":"s","!":"i","|":"i","+":"t"})[c]);
 const words=s.replace(/[^a-z]+/g," ").trim();
 const short=words.replace(/ /g,"").replace(/([a-z])\1+/g,"$1");
 if(/\b(?:fdp|ntm|ntmr|ntr|ntp|nqm|pd|pds|pute[s]?|salope[s]?|encule[es]?|encules|suceur[s]?|nique[s]?|niquer|niquez|connar[ds]*|pedes?|kike|tapete|tapette|zob|kafir|koufar|kouffar)\b/.test(words))return true;
 if(/(?:fils?|filse|fis|fise|bande|espece)(?:de|d)?(?:put|pute|putin|pout|chiene|chien|salop|batard|pede)|(?:niq|nik|nek|nq|baise|bais|encul|bz|n[iy]k)(?:ue|er|e|ez|r)?(?:ta|sa|les|le|la|vos|ton|tes|des|votre|tous|tout|mo[iy])(?:mer|soeur|soer|famile|rac|dar|mort|per|pute|religion|arabe|noir|juif|musul|islam|chretien|alah|dieu|jesus)|(?:vas?|ale[zr]?)t?faire(?:encul|foutre)|encule|salop[e]?|n[iy]quetamer|ntm(?:la|les|sale|toi|fils)|suce(?:ma|la|mon)|(?:ta|sa)merelaput|(?:^|sale)(?:fdp|ntm|pd)$/.test(short))return true;
 if(/(?:jesuis|jsuis|chui|chuis|jesui|jsui|moi|cestmoi|cmoi|im|iam|an[a]?|ici|voici|vrai|seul|faux|real)(?:le|la|un|une|the|ton|votre|vrai|seul|real|vraie){0,4}(?:alah|dieu|jesus|jesuschrist|god|prophete|mohamet|mahomet|muhamad)|(?:alah|dieu|jesus|prophete)(?:cestmoi|cmoi|estmort|nexistepas|estun|estune|akbar|uakbar)|(?:nique|nik|fuck|mort[a-z]{0,4}|insulte|hate|baise|chiesur|pisesur)(?:le|les|la|ton|du|des|sur|aux|au|l){0,2}(?:alah|dieu|jesus|coran|islam|bible|prophete|religion|eglise|mosque|synagogue|mohamed)|(?:sale|mortaux|dehorsles|tousles|nikles|niqueles|tuezles|gazezles)(?:rebeu|renoi|feuj|youd|y[a]?houd|arabe|musulman|juif|chretien|catho|neg|noir|blanc|bougnoul|islamiste|gay|pede|gitan|etranger|immigre|francais)|(?:creve|suicidetoi|vatetuer|jevaiste(?:tuer|violer)|jevaisvous(?:tuer|violer))/.test(short))return true;
 if(/(?:^| )(?:allah|allahu|dieu|jesus|god|islam|coran|bible|prophete|mahomet|religion)(?: |$)/.test(words)&&/\b(?:vrai|faux|seul|insulte|merde|pute|haine|supreme|akbar|meilleur|superieur|inferieur|nique|mort|sale)\b/.test(words))return true;
 return /(?:انا|أنا)\s*(?:هو\s*)?الله|я\s+(?:настоящий\s+)?(?:бог|аллах)/iu.test(raw);
}
// Les annonces copiées par ce spammeur enchaînent des noms et des années.
export function yearListSpam(text) {
  const clean = fold(text).replace(/[^a-z0-9]+/g, " ").trim();
  const pairs = clean.match(/\b[a-z]{3,18} (?:19\d{2}|20\d{2}|2100)\b/g) ?? [];
  if (pairs.length < 3) return false;
  const matched = pairs.reduce((count, pair) => count + pair.length, 0);
  return matched + pairs.length - 1 >= clean.length * 0.8;
}
export function moderation(name,text,allowLinks=false){
 if(/mmk-[0-9a-f]{32}/i.test(text+name))return "secret";
 if(abusive(name)||spamArt(name)||offTopic(name)||hateful(name,true)||hasLink(name))return "name";
 if(!allowLinks&&hasLink(text))return "link";
 if(yearListSpam(text)||abusive(text)||spamArt(text)||offTopic(text)||hateful(text,false))return "text";
 return null;
}
