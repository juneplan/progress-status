# progress-status (진행 상태줄)

Claude Code의 상태줄에 진행 상태를 %로 보여 주는 mod입니다.

```
작업 40% (2/5) · 컨텍스트 31%
```

- **작업**: 작업 목록에서 완료된 항목의 비율입니다. 데스크톱 앱의 작업 목록과 터미널의 작업 목록(`TodoWrite`, `TaskCreate`, `TaskUpdate`)을 모두 따라갑니다.
- **컨텍스트**: 대화가 컨텍스트 창을 얼마나 채웠는지입니다. 턴이 끝날 때마다 갱신됩니다.

작업 목록이 없으면 컨텍스트만, 둘 다 없으면 아무것도 표시하지 않습니다.

## 설치

터미널 세션의 프롬프트에서:

```
/plugin install progress-status --marketplace juneplan/progress-status
```

`Add marketplace?`에 `y`로 답한 뒤, 범위를 고르고 Enter를 누릅니다.

셸에서:

```
claude plugin install progress-status --marketplace juneplan/progress-status
```

데스크톱 앱에서는 `/plugin`이 실행되지 않습니다. 입력창 옆의 +를 누르고 Plugins → Add marketplace에 `juneplan/progress-status`를 넣은 뒤 Add plugin을 누릅니다.

## 알아 둘 점

- 작업 숫자는 mod가 다시 로드되면 0부터 다시 셉니다.
- `/clear`를 하면 숫자가 지워지고, 다음 턴이 끝나면 컨텍스트 %가 다시 나타납니다.
- 하위 에이전트가 따로 쓰는 작업 목록은 세지 않습니다.
- 표시 문구("작업", "컨텍스트")는 `hooks/register.ts`의 `statusLine`에서 바꿀 수 있습니다.
