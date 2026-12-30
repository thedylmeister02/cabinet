import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const root=resolve('android');
const gradleFile=resolve(root,'variables.gradle');
let gradle=await readFile(gradleFile,'utf8');
if(!/minSdkVersion\s*=\s*\d+/.test(gradle))throw new Error('Cannot locate minSdkVersion in the generated Android project.');
gradle=gradle.replace(/minSdkVersion\s*=\s*(\d+)/,(_,version)=>`minSdkVersion = ${Math.max(26,Number(version))}`);
await writeFile(gradleFile,gradle);
const manifestFile=resolve(root,'app/src/main/AndroidManifest.xml');
let manifest=await readFile(manifestFile,'utf8');
manifest=manifest.replace(/android:allowBackup="[^"]*"/,'android:allowBackup="false"');
if(!manifest.includes('android:allowBackup='))manifest=manifest.replace('<application','<application android:allowBackup="false"');
if(!manifest.includes('android:usesCleartextTraffic='))manifest=manifest.replace('<application','<application android:usesCleartextTraffic="false"');
manifest=manifest.replace(/android:icon="[^"]*"/,'android:icon="@drawable/cabinet_icon"').replace(/android:roundIcon="[^"]*"/,'android:roundIcon="@drawable/cabinet_icon"');
if(!manifest.includes('android.permission.CAMERA'))manifest=manifest.replace('</manifest>','<uses-permission android:name="android.permission.CAMERA" />\n</manifest>');
if(!manifest.includes('android.hardware.camera'))manifest=manifest.replace('</manifest>','<uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>');
await writeFile(manifestFile,manifest);
await mkdir(resolve(root,'app/src/main/res/drawable'),{recursive:true});
await writeFile(resolve(root,'app/src/main/res/drawable/cabinet_icon.xml'),`<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
<path android:fillColor="#183c32" android:pathData="M0,0h108v108h-108z"/>
<path android:strokeColor="#e9c98a" android:strokeWidth="3" android:fillColor="#00000000" android:pathData="M31,26h46v56h-46zM31,54h46M54,26v56M42,37v7M66,37v7M42,64v7M66,64v7"/>
</vector>`);
console.log('Android configured: minimum SDK 26, camera optional, cleartext disabled, app backup disabled, Cabinet icon.');
