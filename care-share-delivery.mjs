export function shareUrlUnavailableReason(record){
 if(record?.urlStatus==='unavailable')return 'security';
 if(typeof record?.url!=='string'||!record.url)return 'missing';
 return null;
}

export function validatedShareUrl(record,{href,origin},now=Date.now()){
 if(!record||record.revoked_at||!Number.isFinite(Number(record.expires_at))||Number(record.expires_at)*1000<=now)return null;
 if(shareUrlUnavailableReason(record))return null;
 let parsed;
 try{parsed=new URL(record.url,href);}catch{throw new Error('서버에서 받은 공유 주소가 올바르지 않습니다.');}
 if(parsed.origin!==origin)throw new Error('서버에서 받은 공유 주소가 올바르지 않습니다.');
 return parsed.href;
}

export function beginShareDelivery({url,title,mode,share,copy}){
 const useShare=mode==='share'&&typeof share==='function';
 if(!useShare&&typeof copy!=='function')throw new Error('이 브라우저에서는 링크를 복사할 수 없습니다.');
 return {delivery:useShare?'shared':'copied',action:useShare?share({title,url}):copy(url)};
}

export function beginShareAction({button,record,location,share,copy}){
 if(button?.disabled)return null;
 const url=validatedShareUrl(record,location);
 if(!url)return null;
 return beginShareDelivery({url,title:record.title,mode:button?.dataset?.share?'share':'copy',share,copy});
}
