const addressInput = document.querySelector("#signup-address");
const openAddressSearch = document.querySelector("#open-address-search");
const addressSearchMessage = document.querySelector("#address-search-message");
const nameInput = document.querySelector("#signup-name");
const nicknameInput = document.querySelector("#signup-nickname");
const emailInput = document.querySelector("#signup-email");
const passwordInput = document.querySelector("#signup-password");
const contactInput = document.querySelector("#signup-phone");
const detailAddressInput = document.querySelector("#signup-detail-address");
const checkNicknameButton = document.querySelector("#check-nickname-button");
const checkEmailButton = document.querySelector("#check-email-button");
const signupButton = document.querySelector("#signup-submit");
let verifiedNickname = "";
let verifiedEmail = "";

addressInput.addEventListener("input", () => {
  addressInput.dataset.selectedFromAddressSearch = "false";
});

emailInput.addEventListener("input", () => {
  verifiedEmail = "";
});

nicknameInput.addEventListener("input", () => {
  verifiedNickname = "";
});

contactInput.addEventListener("input", () => {
  contactInput.value = contactInput.value.replace(/\D/g, "").slice(0, 8);
});

checkNicknameButton.addEventListener("click", async () => {
  const nickname = nicknameInput.value.trim();
  if (!nickname || Array.from(nickname).length > 20) {
    window.alert("닉네임을 20자 이내로 입력해 주세요.");
    nicknameInput.focus();
    return;
  }

  checkNicknameButton.disabled = true;
  try {
    const response = await fetch("/api/members/check-nickname", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname }),
    });
    const result = await response.json();

    if (!response.ok) {
      window.alert(result.error ?? "닉네임 중복 확인을 처리하지 못했습니다.");
      return;
    }

    if (result.available) {
      verifiedNickname = nickname;
      window.alert("사용 가능한 닉네임입니다");
      return;
    }

    verifiedNickname = "";
    window.alert("이미 사용중인 닉네임입니다");
  } catch (error) {
    console.error("닉네임 중복 확인 요청에 실패했습니다.", error);
    window.alert("닉네임 중복 확인을 처리하지 못했습니다. 다시 시도해 주세요.");
  } finally {
    checkNicknameButton.disabled = false;
  }
});

checkEmailButton.addEventListener("click", async () => {
  const email = emailInput.value.trim().toLowerCase();
  if (!email || !emailInput.checkValidity() || !email.includes("@")) {
    window.alert("이메일 형식으로 입력해 주세요.");
    emailInput.focus();
    return;
  }

  checkEmailButton.disabled = true;
  try {
    const response = await fetch("/api/members/check-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const result = await response.json();

    if (!response.ok) {
      window.alert(result.error ?? "이메일 중복 확인을 처리하지 못했습니다.");
      return;
    }

    if (result.available) {
      verifiedEmail = email;
      window.alert("사용 가능한 이메일입니다");
      return;
    }

    verifiedEmail = "";
    window.alert("이미 사용중인 이메일입니다");
  } catch (error) {
    console.error("이메일 중복 확인 요청에 실패했습니다.", error);
    window.alert("이메일 중복 확인을 처리하지 못했습니다. 다시 시도해 주세요.");
  } finally {
    checkEmailButton.disabled = false;
  }
});

openAddressSearch.addEventListener("click", () => {
  addressSearchMessage.textContent = "";

  if (!window.kakao || typeof window.kakao.Postcode !== "function") {
    const error = new Error("Kakao 우편번호 서비스를 불러오지 못했습니다.");
    addressSearchMessage.textContent = "주소 검색 서비스를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.";
    console.error(error);
    return;
  }

  try {
    new window.kakao.Postcode({
      oncomplete(data) {
        const address = data.userSelectedType === "R"
          ? data.roadAddress
          : data.jibunAddress;
        const selectedAddress = address || data.address;

        if (!selectedAddress) {
          addressSearchMessage.textContent = "선택한 주소를 가져오지 못했습니다. 다시 검색해 주세요.";
          return;
        }

        addressInput.value = selectedAddress;
        addressInput.dataset.selectedFromAddressSearch = "true";
        addressSearchMessage.textContent = "";
        addressInput.focus();
      },
    }).open();
  } catch (error) {
    addressSearchMessage.textContent = "주소 검색 창을 열지 못했습니다. 다시 시도해 주세요.";
    console.error("주소 검색을 열지 못했습니다.", error);
  }
});

signupButton.addEventListener("click", async () => {
  const requiredInputs = [
    nameInput,
    nicknameInput,
    emailInput,
    passwordInput,
    contactInput,
    addressInput,
    detailAddressInput,
  ];
  if (requiredInputs.some((input) => input.value.trim() === "")) {
    window.alert("모든 정보를 채워야 합니다");
    return;
  }

  if (addressInput.dataset.selectedFromAddressSearch !== "true") {
    window.alert("주소 찾기 버튼으로 주소를 선택해 주세요.");
    openAddressSearch.focus();
    return;
  }

  if (!/^\d{8}$/.test(contactInput.value.trim())) {
    window.alert("연락처 나머지 8자리를 입력해 주세요.");
    contactInput.focus();
    return;
  }

  if (!emailInput.checkValidity()) {
    window.alert("이메일 주소를 확인해 주세요.");
    emailInput.focus();
    return;
  }

  if (verifiedNickname !== nicknameInput.value.trim()) {
    window.alert("닉네임 중복 확인을 해주세요");
    checkNicknameButton.focus();
    return;
  }

  if (verifiedEmail !== emailInput.value.trim().toLowerCase()) {
    window.alert("이메일 중복 확인을 해주세요");
    checkEmailButton.focus();
    return;
  }

  signupButton.disabled = true;
  signupButton.textContent = "가입 중...";

  try {
    const response = await fetch("/api/members", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: nameInput.value.trim(),
        nickname: nicknameInput.value.trim(),
        email: emailInput.value.trim(),
        password: passwordInput.value,
        contact: contactInput.value.trim(),
        address: addressInput.value.trim(),
        detailAddress: detailAddressInput.value.trim(),
      }),
    });
    const result = await response.json();

    if (!response.ok) {
      window.alert(result.error ?? "회원가입을 처리하지 못했습니다.");
      return;
    }

    window.alert(result.message);
    window.location.href = "./login.html";
  } catch (error) {
    console.error("회원가입 요청에 실패했습니다.", error);
    window.alert("회원가입 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    signupButton.disabled = false;
    signupButton.textContent = "회원가입";
  }
});
