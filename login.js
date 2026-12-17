const emailInput = document.querySelector("#login-email");
const passwordInput = document.querySelector("#login-password");
const loginButton = document.querySelector("#login-submit");

loginButton.addEventListener("click", async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || password.trim() === "") {
    window.alert("이메일과 비밀번호를 입력해 주세요.");
    return;
  }

  if (!email.includes("@") || !emailInput.checkValidity()) {
    window.alert("이메일 형식으로 입력해 주세요.");
    emailInput.focus();
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "로그인 중...";

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json();

    if (!response.ok) {
      window.alert(result.error ?? "아이디. 비밀번호가 다릅니다");
      return;
    }

    if (typeof result.nickname !== "string" || result.nickname.trim() === "") {
      throw new Error("로그인 응답에서 회원 닉네임을 확인하지 못했습니다.");
    }

    sessionStorage.setItem("baram-member-nickname", result.nickname);
    window.location.assign("./index.html");
  } catch (error) {
    console.error("로그인 요청에 실패했습니다.", error);
    window.alert("로그인 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "로그인";
  }
});
