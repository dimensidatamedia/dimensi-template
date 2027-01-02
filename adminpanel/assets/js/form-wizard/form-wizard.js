"use strict";
var currentTab = 0;
showTab(currentTab);

function showTab(n) {
  var x = document.getElementsByClassName("tab");
  x[n].style.display = "block";
  if (n == 0) {
    document.getElementById("prevBtn").style.display = "none";
  } else {
    document.getElementById("prevBtn").style.display = "inline";
  }
  if (n == (x.length - 1)) {
    document.getElementById("nextBtn").innerHTML = "Submit";
  } else {
    document.getElementById("nextBtn").innerHTML = "Next";
  }
  fixStepIndicator(n);
}

function nextPrev(n) {
  var x = document.getElementsByClassName("tab");
  if (n == 1 && !validateForm()) return false;

  x[currentTab].style.display = "none";
  currentTab = currentTab + n;

  if (currentTab >= x.length) {
    var form = document.getElementById("regForm");
    if (typeof form.requestSubmit === "function") {
      form.requestSubmit();
    } else if (form.reportValidity()) {
      form.submit();
    }
    return false;
  }

  showTab(currentTab);
}

function validateForm() {
  var x = document.getElementsByClassName("tab");
  var controls = x[currentTab].querySelectorAll("input, select, textarea");
  var valid = true;

  controls.forEach(function (control) {
    var controlValid = control.checkValidity();
    control.classList.toggle("invalid", !controlValid);
    if (!controlValid) {
      control.setAttribute("aria-invalid", "true");
      valid = false;
    } else {
      control.removeAttribute("aria-invalid");
    }
  });

  if (valid) {
    document.getElementsByClassName("step")[currentTab].classList.add("finish");
  }

  return valid;
}

function fixStepIndicator(n) {
  var x = document.getElementsByClassName("step");
  for (var i = 0; i < x.length; i++) {
    x[i].classList.remove("active");
  }
  x[n].classList.add("active");
}
