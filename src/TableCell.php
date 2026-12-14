<?php

namespace itsmng;

use CommonITILObject;
use CommonITILValidation;
use Dropdown;
use Html;

/** Compact HTML values shared by search results and summary tables. */
final class TableCell
{
    private static function colorStyle($color): string
    {
        return preg_match('/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/iD', $color ?? '')
            ? " style='--cell-color: $color'" : '';
    }

    public static function approval($status): string
    {
        [$tone, $icon] = match ((int) $status) {
            CommonITILValidation::ACCEPTED => ['positive', 'check'],
            CommonITILValidation::REFUSED => ['negative', 'times'],
            CommonITILValidation::WAITING => ['pending', 'clock'],
            default => ['neutral', 'minus'],
        };
        $label = htmlspecialchars((string) CommonITILValidation::getStatus($status), ENT_QUOTES, 'UTF-8', false);
        return "<span class='itil-status-label $tone'><i class='fas fa-$icon' aria-hidden='true'></i>$label</span>";
    }

    public static function boolean($value): string
    {
        $icon = $value ? 'check' : 'times';
        return "<span class='cell-boolean'><i class='fas fa-$icon' aria-hidden='true'></i>"
            . Dropdown::getYesNo($value) . "</span>";
    }

    public static function severity($level, string $label): string
    {
        $level = (int) $level;
        $label = htmlspecialchars($label, ENT_QUOTES, 'UTF-8', false);
        if ($level < 1 || $level > 5) {
            return $label;
        }
        return "<span class='cell-severity level-$level'><span aria-hidden='true'>"
            . str_repeat('<i></i>', $level) . "</span>$label</span>";
    }

    public static function projectState($name, $color): string
    {
        if ($name === null || $name === '') {
            return '';
        }
        return "<span class='cell-state'" . self::colorStyle($color) . ">"
            . htmlspecialchars((string) $name, ENT_QUOTES, 'UTF-8', false) . "</span>";
    }

    public static function identifier($id, $priority): string
    {
        $style = self::colorStyle($_SESSION["glpipriority_$priority"] ?? null);
        $title = htmlspecialchars((string) CommonITILObject::getPriorityName($priority), ENT_QUOTES, 'UTF-8', false);
        return "<span class='cell-id'$style title='$title'>#" . (int) $id . "</span>";
    }

    /** Use only the already visible name. Keep the original links and tooltips intact. */
    public static function actor(string $name): string
    {
        $text = html_entity_decode(strip_tags($name), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        // formatUserName can append a visible numeric ID.
        $text = preg_replace('/\s*\(\d+\)\s*$/u', '', $text);
        $parts = preg_split('/\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY);
        if (!$parts) {
            return $name;
        }
        $initials = mb_substr($parts[0], 0, 1);
        if (count($parts) > 1) {
            $initials .= mb_substr(end($parts), 0, 1);
        }
        $initials = htmlspecialchars(mb_strtoupper($initials), ENT_QUOTES, 'UTF-8');
        return "<span class='cell-avatar' aria-hidden='true' data-initials='$initials'></span>" . $name;
    }

    public static function deadline(string $date, bool $late): string
    {
        if (!$late || $date === '') {
            return $date;
        }
        return "<span class='cell-late'><i class='far fa-clock' aria-hidden='true'></i>"
            . "<span class='visually-hidden'>" . __('Late') . " </span>$date</span>";
    }

    public static function deadlineProgress(string $date, int $percent, int $remaining, $color, bool $late): string
    {
        $percent = max(0, min(100, $percent));
        $style = self::colorStyle($color);
        $duration = Html::formatShortDuration($remaining);
        $caption = sprintf(__('%1$s: %2$s'), $late ? __('Late') : __('Remaining'), $duration);
        return "<span class='cell-deadline'$style>" . self::deadline($date, $late)
            . "<span class='deadline-meter'><progress max='100' value='$percent' aria-label='"
            . __s('Progress') . "'></progress>$percent%</span>"
            . "<small>$caption</small></span>";
    }
}
