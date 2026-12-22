# media

크리킷(Cre:Kit)(카페24 `/plugins/`) 상품 미리보기 영상입니다. 카페24 FTP는 mp4를 받지 않아서 여기에 두고 깃허브 Pages로 불러옵니다.

- 카드·상세 메인 영상: `preview/<카페24 상품번호>.mp4`
- 상세 화면 추가 영상: `preview/<상품번호>-2.mp4`, `-3.mp4` … (최대 6개, 썸네일 줄에 순서대로)
- 재생 전 대표 장면·썸네일: 영상과 같은 이름의 `.jpg` (예: `506.jpg`, `506-2.jpg`) (카페24 대표 이미지가 비어 있을 때 대신 보여 줌)
- 기능 미리보기: `plugin/<상품 폴더>/feature1~3.mp4`
- 사용 방법 단계: `plugin/<상품 폴더>/steps/step1~3.mp4`

주소: `https://hosuproduction-netizen.github.io/bulha-apps/media/...` (깃허브 Pages, 올린 뒤 10분 안에 반영)



## version.txt

영상이나 jpg를 바꿔 올릴 때는 `version.txt`의 값도 새로 바꿔 주세요(예: 지금 시각 `202612221640`). 페이지가 이 값을 주소 끝에 `?v=` 로 붙여서, 브라우저에 남은 예전 파일 대신 새 파일을 불러옵니다.
