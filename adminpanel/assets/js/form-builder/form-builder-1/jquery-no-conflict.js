/* Keep Form Builder 1's bundled jQuery available to its AMD modules,
 * but restore the page's original global jQuery for the rest of the theme.
 * RequireJS resolves this callback after the bundle has defined its jquery module.
 */
require(['jquery'], function (formBuilderJQuery) {
  if (formBuilderJQuery && typeof formBuilderJQuery.noConflict === 'function') {
    formBuilderJQuery.noConflict(true);
  }
});
