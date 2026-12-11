/** 웹과 데이터 저장소의 배포 주소를 분리합니다. */
(function(root){
 'use strict';
 const dataBase='https://softm.github.io/homecare-nationwide-care-services-map/data/';
 function dataUrl(path){return new URL(String(path).replace(/^\/?data\//,''),dataBase).href;}
 root.CareWebConfig=Object.freeze({dataBase,dataUrl});
})(globalThis);
