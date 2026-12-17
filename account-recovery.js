const title = document.querySelector("#recovery-title");
const intro = document.querySelector("#recovery-intro");
const fields = document.querySelector("#recovery-fields");
const nameField = document.querySelector("#recovery-name-field");
const phoneField = document.querySelector("#recovery-phone-field");
const emailField = document.querySelector("#recovery-email-field");
const submitButton = document.querySelector("#recovery-submit");
const toggleButton = document.querySelector("#recovery-toggle");

let mode = "id";

toggleButton.addEventListener("click", () => {
  mode = mode === "id" ? "password" : "id";
  const isIdMode = mode === "id";

  title.textContent = isIdMode ? "아이디 찾기" : "비밀번호 찾기";
  intro.textContent = isIdMode
    ? "가입할 때 입력한 이름과 연락처를 입력해 주세요."
    : "가입한 이메일 주소를 입력해 주세요.";
  fields.setAttribute("aria-label", isIdMode ? "아이디 찾기 정보" : "비밀번호 찾기 정보");
  nameField.hidden = !isIdMode;
  phoneField.hidden = !isIdMode;
  emailField.hidden = isIdMode;
  submitButton.textContent = isIdMode ? "아이디 찾기" : "비밀번호 재설정 안내";
  toggleButton.textContent = isIdMode ? "비밀번호 찾기" : "아이디 찾기";
  document.title = `${isIdMode ? "아이디 찾기" : "비밀번호 찾기"} | 바람상점`;
});
