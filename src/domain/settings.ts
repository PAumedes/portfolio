/** The owner's editable texts and contact details. */
export const SETTING_KEYS = ['about_es', 'about_en', 'email', 'instagram'] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export type Settings = Readonly<Record<SettingKey, string>>;
