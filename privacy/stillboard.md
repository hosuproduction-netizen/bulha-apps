# Stillboard 개인정보처리방침

시행일: 2026년 12월 20일

이 방침은 **Stillboard 데스크톱 앱(맥·윈도우)**과 **Stillboard — 레퍼런스 저장 크롬 확장**(이하 "Stillboard")에 적용됩니다.

Stillboard에는 회원가입이나 로그인이 없습니다. 개발자가 운영하는 서버도 없습니다. 사용자가 모은 이미지와 정보는 사용자의 컴퓨터에만 저장되며, 개발자에게 전송되지 않습니다.

## 1. 다루는 정보

**크롬 확장**

사용자가 웹페이지에서 이미지를 우클릭하고 "Stillboard에 저장"을 눌렀을 때만 아래 정보를 다룹니다.

- 사용자가 고른 이미지 파일
- 그 이미지가 있던 페이지의 주소(나중에 출처를 찾기 위해 함께 저장)

이 정보는 같은 컴퓨터에서 실행 중인 Stillboard 앱(`127.0.0.1`)으로만 전달됩니다. 그 밖의 방문 기록, 페이지 내용, 입력 내용, 쿠키는 읽거나 저장하지 않습니다.

확장은 우클릭 메뉴에 프로젝트 목록을 보여 주기 위해 같은 컴퓨터의 Stillboard 앱에서 프로젝트 이름을 가져옵니다. 이 과정도 컴퓨터 밖으로 나가지 않습니다.

**데스크톱 앱**

- 사용자가 넣은 이미지, 이미지 이름, 출처 주소, 보드 배치와 메모는 사용자 컴퓨터의 `문서/Stillboard` 폴더에 저장됩니다.
- 연결을 허락한 크롬 확장의 식별자는 앱 설정 폴더에 저장됩니다.
- "갤러리로 보내기"를 누르면 이미지를 같은 컴퓨터의 다빈치 리졸브로 보냅니다.

## 2. 인터넷 사용

Stillboard는 아래 경우에만 인터넷을 사용하며, 어느 경우에도 사용자의 이미지나 보드 정보를 보내지 않습니다.

- **업데이트 확인**: 하루 한 번까지, GitHub에 공개된 업데이트 정보 파일(`update.json`)을 읽습니다. 이때 일반적인 웹 접속처럼 GitHub가 접속 기록(IP 주소 등)을 남길 수 있으며, 이는 [GitHub 개인정보처리방침](https://docs.github.com/ko/site-policy/privacy-policies/github-general-privacy-statement)을 따릅니다.
- **링크 열기**: 사용자가 레퍼런스 사이트나 출처를 누르면 그 페이지를 사용자의 브라우저로 엽니다.
- **이미지 내려받기**: 크롬 확장은 사용자가 저장을 누른 이미지 하나를 그 이미지가 있는 사이트에서 내려받습니다.
- **의견 보내기**: 사용자의 메일 앱에 새 메일을 열어 줍니다. 메일은 사용자가 직접 보낼 때만 전송되며, 앱 버전과 운영체제 이름이 미리 적혀 있습니다.

Stillboard는 광고, 분석 도구, 사용 통계 수집을 사용하지 않습니다.

## 3. 제3자 제공과 처리 위탁

Stillboard는 사용자 정보를 제3자에게 제공하거나 판매하지 않으며, 처리를 위탁하지 않습니다.

## 4. 보관과 삭제

- 저장된 이미지와 보드는 사용자가 지울 때까지 사용자의 컴퓨터에 남아 있습니다. 앱에서 지우거나 `문서/Stillboard` 폴더를 지우면 삭제됩니다.
- 크롬 확장을 삭제하면 확장이 가진 설정도 함께 삭제됩니다.
- 개발자는 이 정보에 접근할 수 없으므로, 열람·삭제는 사용자가 직접 할 수 있습니다.

## 5. 레퍼런스 이미지 이용

웹에서 모은 이미지의 권리는 각 이미지의 권리자에게 있습니다. 레퍼런스 이미지는 각 사이트의 이용약관 범위 안에서 사용해야 합니다.

## 6. 운영자와 문의

- 운영자: 김호연 (HO YEON KIM)
- 문의: [hykim@hipixelplus.co.kr](mailto:hykim@hipixelplus.co.kr)

## 7. 방침 변경

내용이 바뀌면 이 페이지에 새 시행일과 함께 알립니다.

- 2026년 12월 20일: 처음 시행

---

## Summary (English)

Stillboard (desktop app and the "Stillboard — 레퍼런스 저장" Chrome extension) has no accounts and no developer-run server.

- The extension handles only the image the user right-clicks and chooses to save, together with the URL of the page it came from. It sends them only to the Stillboard app running on the same computer (`127.0.0.1`). It does not read browsing history, page content, form input or cookies.
- The app stores images, names, source URLs and board layouts in the user's `Documents/Stillboard` folder. Nothing is sent to the developer.
- Network use is limited to reading a public update file on GitHub at most once a day, opening links the user clicks, downloading the image the user chose to save, and opening a feedback email in the user's mail app.
- No analytics, ads or tracking. No data is sold, shared with third parties or used for unrelated purposes.
- Data stays on the user's computer until the user deletes it.

Contact: HO YEON KIM, [hykim@hipixelplus.co.kr](mailto:hykim@hipixelplus.co.kr)
