const questions={
 daycare:['빈자리가 있나요?','집 근처까지 차량이 오나요?','한 달 비용은 얼마인가요?','방문 견학이 가능한가요?'],
 facility:['입소 대기가 얼마나 되나요?','식비와 간식비는 얼마인가요?','견학할 수 있나요?'],
 'home-care':['원하는 시간에 방문할 수 있나요?','주말 이용이 가능한가요?'],
 'home-bath':['목욕 차량을 이용할 수 있나요?','방문 전에 준비할 것이 있나요?'],
 'home-nursing':['방문간호를 어떻게 시작하나요?','방문 가능한 요일이 언제인가요?'],
 'short-stay':['희망 날짜에 입소할 수 있나요?','하루 비용은 얼마인가요?'],
 'welfare-equipment':['대여할 수 있는 품목이 무엇인가요?','배송과 설치 비용은 얼마인가요?'],
 dementia:['이용 조건이 어떻게 되나요?','어떤 프로그램을 운영하나요?'],
 'nursing-hospital':['입원 상담을 받을 수 있나요?','간병 방식과 비용이 궁금합니다.']
};
export function mountQuestions(form,type){
 const choices=questions[type];
 if(!choices)return;
 const group=document.createElement('fieldset'),input=form.elements.message;
 group.className='care-question-options';
 group.innerHTML='<legend>자주 묻는 질문 <small>(선택)</small></legend><small>선택한 질문이 남기실 말씀에 추가됩니다.</small><div role="status"></div>';
 const note=group.querySelector('[role=status]');
 for(const question of choices){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';
  label.append(box,question);
  group.insertBefore(label,note);
  let inserted=false;
  box.onchange=()=>{
   note.textContent='';
   const lines=input.value.split('\n');
   if(box.checked){
    if(lines.includes(question))return;
    const value=input.value+(input.value&&!input.value.endsWith('\n')?'\n':'')+question;
    if(value.length>input.maxLength){
     box.checked=false;
     note.textContent=`입력 가능한 글자 수가 ${input.maxLength-input.value.length}자 남았습니다. 내용을 줄여 주세요.`;
     return;
    }
    input.value=value;inserted=true;
   }else if(inserted){
    const index=lines.lastIndexOf(question);
    if(index>=0){lines.splice(index,1);input.value=lines.join('\n');}
    inserted=false;
   }
   input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  input.addEventListener('input',()=>{
   if(!input.value.split('\n').includes(question)){box.checked=false;inserted=false;}
  });
 }
 input.closest('label').before(group);
}

const regions=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
export function makeAttempt(row,type,placement){
 const area=String(row.a||'').trim().split(/\s/)[0];
 const province=({'충청북도':'충북','충청남도':'충남','경상북도':'경북','경상남도':'경남','전라북도':'전북','전라남도':'전남'})[area]||regions.find(r=>area.startsWith(r))||'기타';
 const visitId=globalThis.careSocialVisit?.();
 return {id:crypto.randomUUID(),type,placement,province,...(visitId?{visitId}:{})};
}
