"use strict";

function scroll_to_class(element_class, removed_height) {
	var target = $(element_class).offset();
	if (target) {
		var scroll_to = target.top - removed_height;
		if ($(window).scrollTop() !== scroll_to) {
			$("html, body").stop().animate({ scrollTop: scroll_to }, 0);
		}
	}
}

function bar_progress(progress_line_object, direction) {
	var number_of_steps = progress_line_object.data("number-of-steps");
	var now_value = progress_line_object.data("now-value");
	var delta = number_of_steps ? 100 / number_of_steps : 0;
	var new_value = direction === "right" ? now_value + delta : now_value - delta;
	progress_line_object.css("width", new_value + "%").data("now-value", new_value);
}

(function ($) {
	"use strict";

	var $wizard = $(".f1");
	if (!$wizard.length) return;

	function setInvalid(control, invalid) {
		$(control).toggleClass("input-error", invalid);
		if (invalid) {
			control.setAttribute("aria-invalid", "true");
		} else {
			control.removeAttribute("aria-invalid");
		}
	}

	function validateDate($scope) {
		var day = $scope.find("#dd")[0];
		var month = $scope.find("#mm")[0];
		var year = $scope.find("#yyyy")[0];
		if (!day || !month || !year) return true;

		day.setCustomValidity("");
		var complete = day.value !== "" && month.value !== "" && year.value !== "";
		if (!complete) return true;

		var d = Number(day.value);
		var m = Number(month.value);
		var y = Number(year.value);
		var date = new Date(0);
		date.setFullYear(y, m - 1, d);
		date.setHours(0, 0, 0, 0);
		var validDate = Number.isInteger(d) && Number.isInteger(m) &&
			Number.isInteger(y) && date.getFullYear() === y &&
			date.getMonth() === m - 1 && date.getDate() === d;
		day.setCustomValidity(validDate ? "" : "Enter a valid calendar date.");
		return validDate;
	}

	function validateStep($fieldset) {
		var controls = $fieldset.find("input, select, textarea").toArray();
		var repeatPassword = $fieldset.find("#f1-repeat-password")[0];
		if (repeatPassword) {
			repeatPassword.setCustomValidity("");
			var password = $fieldset.find("#f1-password")[0];
			if (password && repeatPassword.value !== password.value) {
				repeatPassword.setCustomValidity("Passwords do not match.");
			}
		}
		validateDate($fieldset);

		var firstInvalid = null;
		controls.forEach(function (control) {
			var invalid = !control.checkValidity();
			setInvalid(control, invalid);
			if (invalid && !firstInvalid) firstInvalid = control;
		});
		if (firstInvalid) {
			firstInvalid.focus();
			firstInvalid.reportValidity();
			return false;
		}
		return true;
	}

	function validateAll() {
		var $fieldsets = $wizard.find("fieldset");
		var firstInvalid = null;
		$fieldsets.each(function () {
			if (!validateStep($(this)) && !firstInvalid) {
				firstInvalid = $(this).find('[aria-invalid="true"]')[0];
			}
		});
		if (firstInvalid) {
			$(firstInvalid).closest("fieldset").show();
			firstInvalid.focus();
			return false;
		}
		return true;
	}

	var $navbar = $("#top-navbar-1");
	$navbar.on("shown.bs.collapse hidden.bs.collapse", function () {
		if (typeof $.backstretch === "function") $.backstretch("resize");
	});

	$wizard.find("fieldset").hide().first().show();
	$wizard.find("input, select, textarea").on("input change", function () {
		setInvalid(this, false);
		if (this.id === "dd" || this.id === "mm" || this.id === "yyyy") {
			var day = $wizard.find("#dd")[0];
			if (day) day.setCustomValidity("");
		}
		if (this.id === "f1-password" || this.id === "f1-repeat-password") {
			var repeat = $wizard.find("#f1-repeat-password")[0];
			if (repeat && repeat.value && repeat.value === $wizard.find("#f1-password").val()) {
				repeat.setCustomValidity("");
				setInvalid(repeat, false);
			}
		}
	});

	$wizard.find(".btn-next").on("click", function () {
		var $fieldset = $(this).closest("fieldset");
		if (!validateStep($fieldset)) return;

		$fieldset.fadeOut(400, function () {
			var $next = $fieldset.next("fieldset");
			if (!$next.length) return;
			$wizard.find(".f1-step.active").removeClass("active").addClass("activated").next().addClass("active");
			bar_progress($wizard.find(".f1-progress-line"), "right");
			$next.fadeIn();
			scroll_to_class($wizard, 20);
		});
	});

	$wizard.find(".btn-previous").on("click", function () {
		var $fieldset = $(this).closest("fieldset");
		$fieldset.fadeOut(400, function () {
			var $previous = $fieldset.prev("fieldset");
			if (!$previous.length) return;
			$wizard.find(".f1-step.active").removeClass("active").prev().removeClass("activated").addClass("active");
			bar_progress($wizard.find(".f1-progress-line"), "left");
			$previous.fadeIn();
			scroll_to_class($wizard, 20);
		});
	});

	$wizard.on("submit", function (event) {
		if (!validateAll()) event.preventDefault();
	});
})(jQuery);
