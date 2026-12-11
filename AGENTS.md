# dolbomhannun 웹 저장소

- 이 저장소는 화면·정적 자산·PWA만 관리한다.
- data/, source-data/, Python 수집 코드, Cloudflare 서비스·배포 코드는 homecare-nationwide-care-services-map에 유지한다.
- 데이터 URL은 care-web-config.js에서 관리한다. 새 화면에 상대 data/ 요청을 추가하지 않는다.
- 회원 API와 기관정보 API 주소·인증 방식을 임의 변경하지 않는다.
- 기존 저장소 파일을 수정하거나 수집 작업을 이 저장소로 복사하지 않는다.
- 도메인 설정은 사용자가 담당한다. 별도 요청 없이 원격 생성·푸시·도메인 변경을 하지 않는다.
- 배포 전 npm run build 및 npm run check를 실행하고 모바일·PC에서 검색·상세·사진을 확인한다.
