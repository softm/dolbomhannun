const fixtureCare={i:'12345678901',n:'시험 요양원',a:'경기도 안양시',x:126.96,y:37.39};
window.detailFixture={
  root:'#detailBody',scroller:()=>CareDetailLayout.scroller(document.getElementById('detailBody')),
  badge:'#detailBody [data-hn-badge]',target:'#copyAddress',
  expected:[['.detail-line','지정일 미확인']],
  open(){CONFIG={label:'요양원',source:'nhis',count:1};openDetail(fixtureCare);},
  refresh(){openDetail({...fixtureCare,n:'시험 요양원 갱신'});}
};
