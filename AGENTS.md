## 한눈·해요 공통 개발 기준 (작업 전 필수 참조)

- 모든 신규 개발·수정·검토 작업을 시작하기 전에 [중앙 AGENTS.md](https://github.com/softm/hannun-development-standards/blob/main/AGENTS.md), [COMMON-LIBRARIES.md](https://github.com/softm/hannun-development-standards/blob/main/COMMON-LIBRARIES.md), [library-inventory.json](https://github.com/softm/hannun-development-standards/blob/main/library-inventory.json), [WEB-MAP.md](https://github.com/softm/hannun-development-standards/blob/main/WEB-MAP.md) 및 해당 분야의 세부 지침을 우선 확인한다.
- 대상 서비스 최신 main과 현재 적용된 공통 라이브러리의 실제 버전/commit, 공개 API, 호환성 및 중복 구현을 먼저 확인한다. 재사용 기능은 독립 공통 모듈을 우선 사용하며 전체 앱 템플릿이나 공통 소스를 복제하지 않는다.
- 중앙 기준을 접근할 수 없으면 해당 사실을 기록하고 기존 pin과 서비스 동작을 유지한다. 사용자 최신 지시 및 서비스별 승인된 예외를 우선하며 고유 기능·데이터·테마·운영 설정은 보존한다.
- 공통 라이브러리 변경은 호환성, 고정 버전, 검증 및 롤백을 기록한다. main 병합·운영 배포·릴리스·앱 게시·광고/인증 변경은 별도 요청 범위에서만 수행한다.

# dolbomhannun 웹 저장소

- 이 저장소는 화면·정적 자산·PWA만 관리한다.
- data/, source-data/, Python 수집 코드, Cloudflare 서비스·배포 코드는 homecare-nationwide-care-services-map에 유지한다.
- 데이터 URL은 care-web-config.js에서 관리한다. 새 화면에 상대 data/ 요청을 추가하지 않는다.
- 회원 API와 기관정보 API 주소·인증 방식을 임의 변경하지 않는다.
- 기존 저장소 파일을 수정하거나 수집 작업을 이 저장소로 복사하지 않는다.
- 도메인 설정은 사용자가 담당한다. 별도 요청 없이 원격 생성·푸시·도메인 변경을 하지 않는다.
- 배포 전 npm run build 및 npm run check를 실행하고 모바일·PC에서 검색·상세·사진을 확인한다.
