# 05단계 직접 확인 5번: Ctrl+C로 개발 서버 끄기

- **확인한 사람과 날:** 사람, 2026-11-28
- **절차와 기대 결과:** [test-plan 5장](../test-plan.md#5-직접-확인-목록)의 5번
- **결과:** 통과(사람의 확인)

사람이 붙여 준 터미널 출력이다.

```text
Local:   http://localhost:5173/
  ➜  Network: use --host to expose
  ➜  press h + enter to show help
{"t":"2026-11-28T10:55:43.006Z","level":"info","msg":"server.stopping"}
Terminate batch job (Y/N)? 
^Cerror: script "dev" exited with code 130
일괄 작업을 끝내시겠습니까 (Y/N)? ^C
```

출력에서 보이는 것은 `server.stopping` 한 번과 종료 코드 130이다. 묻는 말에는 Y 대신 Ctrl+C로 답했다. 다시 띄운 서버가 5173에서 뜨는 것은 이 출력에 없고, 잘 됐다는 사람의 말로 적는다.
