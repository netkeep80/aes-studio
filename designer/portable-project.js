// One complete project document; its collection key is external to AES/5.
// Same bound as the pinned HTML_DBMS host's existing exportJson capability.
const portableBytes=8*1024*1024;
function portableKey(key){
  assert(typeof key==='string','Некорректный ключ проекта.');
  // The source key is a native JSON property, not a file name or apparatus
  // ID. Preserve it, including slashes, tilde and own special names.
  return key;
}
function encodeProject(key,value){
  portableKey(key);checkModel(value);
  const text=JSON.stringify({projects:{[key]:value}});
  assert(text.length<=portableBytes&&new TextEncoder().encode(text).length<=portableBytes,'Размер файла проекта превышает 8 МиБ.');
  return text;
}
function decodeProject(bytes){
  assert(bytes.byteLength<=portableBytes,'Размер файла проекта превышает 8 МиБ.');
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  const envelope=parsePortableJSON(text);
  shape(envelope,['projects']);
  assert(dict(envelope.projects)&&count(envelope.projects)===1,'Файл должен содержать ровно один проект.');
  const [key,value]=Object.entries(envelope.projects)[0];
  portableKey(key);checkModel(value);
  return {key,value};
}
