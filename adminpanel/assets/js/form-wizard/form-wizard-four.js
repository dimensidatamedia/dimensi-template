(function ($) {
    "use strict";

    var $wizard = $("#wizard");
    if (!$wizard.length || typeof $.fn.smartWizard !== "function") return;

    function stepPanel($anchor) {
        var href = $anchor.attr("href");
        if (!href || href.charAt(0) !== "#") return $();
        var panel = document.getElementById(href.slice(1));
        return panel ? $(panel) : $();
    }

    function validateStep($anchor) {
        var $panel = stepPanel($anchor);
        if (!$panel.length) return true;

        var password = $panel.find("#exampleInputPassword1")[0];
        var confirmation = $panel.find("#exampleInputcPassword1")[0];
        if (password && confirmation) {
            confirmation.setCustomValidity("");
            if (confirmation.value && confirmation.value !== password.value) {
                confirmation.setCustomValidity("Passwords do not match.");
            }
        }

        var firstInvalid = null;
        $panel.find("input, select, textarea").each(function () {
            var invalid = !this.checkValidity();
            if (invalid) {
                this.setAttribute("aria-invalid", "true");
                if (!firstInvalid) firstInvalid = this;
            } else {
                this.removeAttribute("aria-invalid");
            }
        });

        if (firstInvalid) {
            firstInvalid.focus();
            firstInvalid.reportValidity();
            return false;
        }
        return true;
    }

    $wizard.on("input change", "input, select, textarea", function () {
        this.removeAttribute("aria-invalid");
        if (this.id === "exampleInputPassword1" || this.id === "exampleInputcPassword1") {
            var password = document.getElementById("exampleInputPassword1");
            var confirmation = document.getElementById("exampleInputcPassword1");
            if (password && confirmation && confirmation.value === password.value) {
                confirmation.setCustomValidity("");
                confirmation.removeAttribute("aria-invalid");
            }
        }
    });

    $wizard.smartWizard({
        transitionEffect: "slideleft",
        onLeaveStep: function ($currentStep) {
            return validateStep($currentStep);
        },
        onFinish: function () {
            var $currentStep = $wizard.find("ul > li > a.selected").first();
            if (!validateStep($currentStep)) return;
            $wizard.smartWizard("showMessage", "Congratulation ! All step Done.");
        }
    });
})(jQuery);
