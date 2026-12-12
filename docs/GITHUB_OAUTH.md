# GitHub OAuth 로그인 설정

할 일 앱은 GitHub 계정으로 로그인합니다. 로그인하면 GitHub username과 avatar_url을 DB에 저장하고, 본인의 할 일·목표·계획만 보고 수정할 수 있습니다.

## 1. GitHub OAuth App 만들기

1. GitHub에서 **Settings → Developer settings → OAuth Apps → New OAuth App** 으로 이동합니다.
2. 아래 값을 입력합니다.
   - **Application name**: 자유롭게 (예: `todo-app local`)
   - **Homepage URL**: `http://localhost:3000`
   - **Authorization callback URL**: `http://localhost:3000/auth/github/callback`
3. **Register application**을 누릅니다.
4. **Client ID**를 복사합니다.
5. **Generate a new client secret**을 누르고 생성된 secret을 복사합니다. 이 값은 한 번만 보여집니다.

callback URL은 코드의 실제 경로(`app/auth/github/callback/route.ts`)와 같아야 합니다. 포트나 호스트를 바꾸면 OAuth App의 callback URL도 함께 바꿔야 합니다.

## 2. 환경 변수 설정

프로젝트 루트의 `.env` 파일에 아래 세 값을 넣습니다. `.env`는 `.gitignore`에 있어서 커밋되지 않습니다.

| 변수 이름 | 설명 |
|---|---|
| `MONGODB_URI` | MongoDB 연결 문자열 |
| `GITHUB_CLIENT_ID` | 1단계에서 복사한 Client ID |
| `GITHUB_CLIENT_SECRET` | 1단계에서 생성한 client secret |

```
MONGODB_URI=<MongoDB 연결 문자열>
GITHUB_CLIENT_ID=<Client ID>
GITHUB_CLIENT_SECRET=<client secret>
```

> 주의: client secret은 서버에서만 쓰입니다. 소스 코드에 직접 적거나, 채팅·커밋·문서에 붙여넣지 마세요. 노출되면 GitHub에서 secret을 다시 생성하고 `.env`만 수정하면 됩니다.

설정 후 개발 서버를 다시 시작합니다.

```bash
npm run dev
```

## 3. 로그인 동작 확인

1. 브라우저에서 `http://localhost:3000`을 엽니다.
2. 상단 **GitHub로 로그인**을 누릅니다.
3. GitHub 권한 화면에서 승인하면 `/dashboard`로 돌아오고, 상단에 본인의 avatar와 username이 보입니다.
4. **로그아웃**을 누르면 서버 세션이 삭제되고 로그인 안내 화면이 나옵니다.

API 동작은 로그인 없이 호출하면 `401`을 받는 것으로 확인할 수 있습니다.

```bash
curl -i http://localhost:3000/api/goals          # 401 Authentication required
```

## 4. 기존 데이터 연결 (마이그레이션)

로그인 기능을 추가하기 전에 만든 목표, 주간 계획, 할 일에는 소유자가 없습니다. 아래 명령으로 한 사용자에게 연결합니다. 먼저 그 사용자가 한 번 로그인해서 DB에 존재해야 합니다.

```bash
# 1) 드라이런: 대상 개수만 출력하고 아무것도 바꾸지 않음
npm run migrate:owner -- --username=<본인 GitHub username>

# 2) 적용: 소유자가 없는 문서만 연결함 (여러 번 실행해도 안전)
npm run migrate:owner -- --username=<본인 GitHub username> --apply
```

이미 소유자가 있는 문서는 건드리지 않습니다.

## 5. 문제 해결

| 증상 | 원인과 해결 |
|---|---|
| GitHub에서 `redirect_uri` 오류 | OAuth App의 callback URL이 `http://localhost:3000/auth/github/callback`과 다릅니다. 1단계의 값을 확인하세요. |
| 로그인 후 `/dashboard?authError=state` | 브라우저 쿠키가 막혀 있거나, 로그인 시작과 콜백 사이에 쿠키가 사라졌습니다. 쿠키 허용 후 다시 시도하세요. |
| 로그인 후 `/dashboard?authError=github` | GitHub에서 code 교환이 실패했습니다. Client ID와 secret이 같은 OAuth App의 값인지 확인하세요. |
| 서버 로그에 `GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set` | `.env`에 값이 없거나 개발 서버를 재시작하지 않았습니다. |
