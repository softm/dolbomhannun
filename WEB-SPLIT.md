# 웹 저장소 분리

## 출처

원본: softm/homecare-nationwide-care-services-map
원본 커밋: d0aed2759cea19f20a03fb0151a6b78c4aea04cc

원본 파일과 이력은 그대로 유지한다. 이 저장소에는 웹 파일만 복사했다.

## 데이터·서버

- 정적 데이터: https://softm.github.io/homecare-nationwide-care-services-map/data/
- 회원 API: https://api.dolbomhannun.kr
- 기관정보 API: https://softm-homecare-pilot.softm.workers.dev
- 공통 계정: https://softm-hannun-account.softm.workers.dev
- localhost 회원 개발 연결: localhost:8788 (기존 동작 유지)
- Python 수집·가공, 데이터 갱신 Actions, Cloudflare 배포는 원본 저장소에 유지한다.

## 사용자가 수행할 도메인 전환

1. 원본 저장소 Pages의 사용자 지정 도메인을 해제한다. 원본의 CNAME 파일도 다시 도메인을 연결하지 않도록 처리한다. 원본 Pages 자체는 유지한다.
2. 원본 기본 Pages URL의 data/care/manifest.json과 .gz가 200으로 직접 응답하고 dolbomhannun.kr로 리다이렉트하지 않는지 확인한다.
3. 새 저장소 Pages를 main / (root)로 설정하고 dolbomhannun.kr을 연결한다. DNS와 HTTPS 설정을 확인한다.
4. 실제 운영 주소에서 데이터 CORS, 로그인 쿠키, 지도 SDK 도메인 허용, 사진·비교·보고서를 점검한다.

도메인을 옮기기 전에는 원본 데이터 URL이 기존 dolbomhannun.kr로 리다이렉트할 수 있다. 새 웹으로 이동한 뒤에도 이 리다이렉트가 남으면 데이터 요청이 실패한다. 실패를 빈 검색 결과로 간주하지 않는다.

## 개발·검증

npm run build
npm run check
npm run serve

로컬 주소: http://localhost:3001
새 웹 소스와 데이터는 별도로 배포한다. 데이터 갱신을 위해 웹 재배포는 필요 없다.
regions/ 및 sitemap.xml은 분리 시점의 SEO 스냅샷이다. 검색 결과는 기존 저장소의 실시간 배포 데이터를 읽는다. SEO 페이지 자체의 주기적 갱신은 별도 동기화가 필요하다.
원본에서 자동 생성하는 index.html 등 웹 소스를 새 저장소로 덮어쓰지 않는다.

## 로컬 분리 검증 결과 (2026-12-11)

- HTML 856개: 데이터 설정 로딩 및 JS/CSS/이미지 참조 검사 통과.
- 외부 데이터 URL·서버 코드 제외·Cloudflare 주소 유지 검사 3건 통과.
- 웹 파일만 제공한 전용 숨김 브라우저에서 390px·1440px 목록 각 19곳 및 기관 상세 표시 확인. 실제 기존 Pages 데이터 주소 요청과 JavaScript 오류 없음 확인.
- 브라우저 검사는 운영 도메인의 화면 응답만 로컬 파일로 대체했으며 데이터는 실제 서버에서 읽음. 도메인 전환 후 직접 데이터 주소 응답·로그인·지도 SDK는 추가 확인 필요.
- 기존 저장소 변경 없음. 웹 저장소 원격은 https://github.com/softm/dolbomhannun 이며 도메인 설정은 사용자가 담당함.

브라우저 재검증: Playwright가 설치된 환경에서 `node scripts/check-browser.mjs`. 별도 설치 경로는 PLAYWRIGHT_MODULE, 브라우저 실행 파일은 PLAYWRIGHT_EXECUTABLE_PATH로 지정 가능.
