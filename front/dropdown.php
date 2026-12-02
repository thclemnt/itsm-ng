<?php

/**
 * ---------------------------------------------------------------------
 * GLPI - Gestionnaire Libre de Parc Informatique
 * Copyright (C) 2015-2022 Teclib' and contributors.
 *
 * http://glpi-project.org
 *
 * based on GLPI - Gestionnaire Libre de Parc Informatique
 * Copyright (C) 2003-2014 by the INDEPNET Development Team.
 *
 * ---------------------------------------------------------------------
 *
 * LICENSE
 *
 * This file is part of GLPI.
 *
 * GLPI is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 2 of the License, or
 * (at your option) any later version.
 *
 * GLPI is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with GLPI. If not, see <http://www.gnu.org/licenses/>.
 * ---------------------------------------------------------------------
 */

include('../inc/includes.php');

Session::checkLoginUser();

Html::header(__('Setup'), $_SERVER['PHP_SELF'], "config", "commondropdown");

$optgroup = Dropdown::getStandardDropdownItemTypes();
if (count($optgroup) > 0) {
    echo "<div class='container dropdown-hub'>";
    echo "<h1 class='hub-title'>" . _n('Dropdown', 'Dropdowns', Session::getPluralNumber()) . "</h1>";
    echo "<div class='hub-filter'>";
    echo "<i class='fas fa-search' aria-hidden='true'></i>";
    echo "<input type='search' id='list_nav_filter' placeholder=\"" . __s('Search') . "\" aria-label=\"" . __s('Search') . "\" autocomplete='off'>";
    echo "</div>";
    Dropdown::showItemTypeList($optgroup);
    echo "</div>";

    echo Html::scriptBlock(<<<JS
        $('#list_nav_filter').on('input', function() {
            var query = this.value.trim().toLowerCase();
            $('#list_nav .card').each(function() {
                var shown = 0;
                $(this).find('.list-group-item').each(function() {
                    var link = $(this);
                    var label = link.data('label');
                    if (label === undefined) {
                        label = link.text();
                        link.data('label', label);
                    }
                    var index = label.toLowerCase().indexOf(query);
                    link.text(label).toggle(index >= 0);
                    if (query !== '' && index >= 0) {
                        link.empty().append(
                            document.createTextNode(label.slice(0, index)),
                            $('<mark>').text(label.slice(index, index + query.length)),
                            document.createTextNode(label.slice(index + query.length))
                        );
                    }
                    shown += index >= 0 ? 1 : 0;
                });
                $(this).toggle(shown > 0);
            });
        });
    JS);
} else {
    Html::displayRightError();
}

Html::footer();
