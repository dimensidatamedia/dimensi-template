(function($) {
    "use strict";
    var formWizardTwo = {
        init: function() {
            var navListItems = $('div.setup-panel div a'),
                allWells = $('.setup-content'),
                allNextBtn = $('.nextBtn');

            allWells.hide();
            navListItems.not(':first').addClass('disabled');

            navListItems.on('click', function(e) {
                e.preventDefault();
                var $target = $($(this).attr('href')),
                    $item = $(this);

                if (!$item.hasClass('disabled')) {
                    navListItems.removeClass('btn btn-light').addClass('btn btn-primary');
                    $item.addClass('btn btn-light');
                    allWells.hide();
                    $target.show();
                    $target.find('input, select, textarea').first().trigger('focus');
                }
            });

            allNextBtn.on('click', function() {
                var curStep = $(this).closest('.setup-content'),
                    curStepBtn = curStep.attr('id'),
                    nextStepWizard = $('div.setup-panel div a[href="#' + curStepBtn + '"]')
                        .parent().next().children('a'),
                    controls = curStep.find('input, select, textarea').toArray(),
                    firstInvalid = null;

                curStep.find('.mb-3').removeClass('has-error');
                controls.forEach(function(control) {
                    var valid = control.checkValidity();
                    control.setAttribute('aria-invalid', valid ? 'false' : 'true');
                    $(control).closest('.mb-3').toggleClass('has-error', !valid);
                    if (!valid && !firstInvalid) firstInvalid = control;
                });

                if (firstInvalid) {
                    firstInvalid.focus();
                    firstInvalid.reportValidity();
                    return;
                }

                nextStepWizard.removeClass('disabled').removeAttr('disabled').trigger('click');
            });
            
            $('div.setup-panel div a.btn-primary').first().trigger('click');
        }
    };

    $(function() {
        formWizardTwo.init();
    });
})(jQuery);
