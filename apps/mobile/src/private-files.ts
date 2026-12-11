import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Documents from 'expo-document-picker';
import * as Images from 'expo-image-picker';
import { manipulateAsync,SaveFormat } from 'expo-image-manipulator';
import { File,Paths } from 'expo-file-system';

export type PickedFile={uri:string;name:string;size?:number};

export async function pickDocument() {
  const result=await Documents.getDocumentAsync({
    type:['application/pdf','image/jpeg','image/png','image/webp'],
    copyToCacheDirectory:true,
  });
  return result.canceled?null:result.assets[0];
}

export async function pickPhoto(camera:boolean,progress=false):Promise<PickedFile|null> {
  if(camera) {
    if(Platform.OS==='web')throw new Error('Use document selection in the web preview.');
    const permission=await Images.requestCameraPermissionsAsync();
    if(!permission.granted)throw new Error('Camera access was declined. Select a file instead.');
  }
  const result=await (camera?Images.launchCameraAsync:Images.launchImageLibraryAsync)({mediaTypes:['images'],exif:false,quality:1});
  if(result.canceled)return null;
  const item=result.assets[0];
  if(!progress)return {uri:item.uri,name:item.fileName??'Captured report',size:item.fileSize};
  try {
    const edited=await manipulateAsync(item.uri,item.width>1800?[{resize:{width:1800}}]:[],{compress:0.8,format:SaveFormat.JPEG});
    return {uri:edited.uri,name:'Progress photo.jpg'};
  } finally {
    clearTemporary(item.uri);
  }
}

export function clearTemporary(uri:string) {
  if(Platform.OS==='web'||!uri.startsWith(Paths.cache.uri.replace(/\/+$/,'')+'/'))return;
  try { const file=new File(uri);if(file.exists)file.delete(); } catch {}
}

export async function pickFeedbackScreenshot() {
  const result=await Images.launchImageLibraryAsync({mediaTypes:['images'],exif:false,quality:1});
  if(result.canceled)return null;
  const image=result.assets[0];
  try {
    if(image.fileSize&&image.fileSize>5_000_000)throw new Error('Choose an image of up to 5 MB.');
    const maxSide=Math.max(image.width,image.height);
    const resize=maxSide<=1280?[]:[{resize:image.width>=image.height?{width:1280}:{height:1280}}];
    const png=await manipulateAsync(image.uri,resize,{base64:true,format:SaveFormat.PNG});
    try {
      if(!png.base64||png.base64.length>682668)throw new Error('Choose a cropped screenshot.');
      return png.base64;
    } finally {clearTemporary(png.uri);}
  } finally {clearTemporary(image.uri);}
}

export async function readBytes(item:PickedFile,max:number) {
  try {
    const file=Platform.OS==='web'?null:new File(item.uri);
    const size=item.size??file?.size;
    if(size!==undefined&&(size<1||size>max))throw new Error('The selected file exceeds the size limit or is empty.');
    const bytes=file?await file.arrayBuffer():await (await fetch(item.uri)).arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>max)throw new Error('The selected file exceeds the size limit or is empty.');
    return bytes;
  } finally {
    clearTemporary(item.uri);
  }
}

export async function checksum(bytes:ArrayBuffer) {
  const hash=await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,bytes);
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function inlinePhoto(blob:Blob) {
  return await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Unable to display this photo.'));
    reader.onerror=()=>reject(new Error('Unable to display this photo.'));
    reader.readAsDataURL(blob);
  });
}
