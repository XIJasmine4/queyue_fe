import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PageHeader from "@/components/layout/PageHeader";
import Avatar from "@/components/common/Avatar";
import { userService } from "@/services/userService";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { AddIcon, CameraIcon, CloseIcon } from "@/components/icons/Icon";
import styles from "./EditProfilePage.module.css";

const genderOptions = [
  { label: "保密", value: "" },
  { label: "男", value: "男" },
  { label: "女", value: "女" }
];

const parseTags = (value?: string | null) => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter(item => typeof item === "string").map(item => item.trim()).filter(Boolean);
    }
  } catch {
  }
  return value.split(",").map(item => item.trim()).filter(Boolean);
};

const daysInMonth = (year: string, month: string) => {
  if (!year || !month) return 31;
  return new Date(Number(year), Number(month), 0).getDate();
};

const EditProfilePage = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, userInfo, loading: authLoading, refreshUser, refreshUserInfo } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [avatar, setAvatar] = useState("");
  const [nickName, setNickName] = useState("");
  const [introduce, setIntroduce] = useState("");
  const [school, setSchool] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [gender, setGender] = useState("");
  const [birthdayYear, setBirthdayYear] = useState("");
  const [birthdayMonth, setBirthdayMonth] = useState("");
  const [birthdayDay, setBirthdayDay] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/profile/edit" } });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    setAvatar(user.avatar || "");
    setNickName(user.nickName || "");
    let cancelled = false;
    refreshUserInfo()
      .then(data => {
        if (cancelled || !data) return;
        setIntroduce(data.bio || "");
        setSchool(data.school || "");
        setTags(parseTags(data.tagsJson));
        setGender(data.gender || "");
        const birthday = data.birthday || "";
        const [year = "", month = "", day = ""] = birthday.split("-");
        setBirthdayYear(year);
        setBirthdayMonth(month ? String(Number(month)) : "");
        setBirthdayDay(day ? String(Number(day)) : "");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refreshUserInfo, user]);

  if (authLoading || !user) {
    return null;
  }

  const handleAvatarClick = () => {
    if (uploading) return;
    fileInputRef.current?.click();
  };

  const handleAddTag = () => {
    setTags(current => current.some(tag => !tag.trim()) ? current : [...current, ""]);
  };

  const handleTagChange = (index: number, value: string) => {
    setTags(current => current.map((tag, tagIndex) => tagIndex === index ? value : tag));
  };

  const handleRemoveTag = (index: number) => {
    setTags(current => current.filter((_, tagIndex) => tagIndex !== index));
  };

  const handleBirthdayYearChange = (value: string) => {
    setBirthdayYear(value);
    const maxDay = daysInMonth(value, birthdayMonth);
    if (birthdayDay && Number(birthdayDay) > maxDay) setBirthdayDay(String(maxDay));
  };

  const handleBirthdayMonthChange = (value: string) => {
    setBirthdayMonth(value);
    const maxDay = daysInMonth(birthdayYear, value);
    if (birthdayDay && Number(birthdayDay) > maxDay) setBirthdayDay(String(maxDay));
  };

  const handleAvatarSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const updatedUser = await userService.uploadAvatar(file);
      setAvatar(updatedUser.avatar || "");
      await refreshUser();
      await refreshUserInfo(true);
      toast.success("头像更新成功");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "头像上传失败");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (!nickName.trim()) {
      toast.error("昵称不能为空");
      return;
    }
    const birthdayParts = [birthdayYear, birthdayMonth, birthdayDay];
    if (birthdayParts.some(Boolean) && birthdayParts.some(value => !value)) {
      toast.error("请选择完整的生日");
      return;
    }
    const birthday = birthdayParts.every(Boolean)
      ? `${birthdayYear}-${birthdayMonth.padStart(2, "0")}-${birthdayDay.padStart(2, "0")}`
      : undefined;
    setSaving(true);
    try {
      await userService.updateInfo({
        id: user.id,
        nickName: nickName.trim(),
        bio: introduce.trim(),
        school: school.trim(),
        tagsJson: JSON.stringify(tags.map(tag => tag.trim()).filter(Boolean)),
        gender: gender || undefined,
        birthday
      });
      await Promise.all([refreshUser(), refreshUserInfo(true)]);
      toast.success("保存成功");
      navigate("/profile");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <PageHeader
      title="资料编辑"
      back
      right={
        <button type="button" className={styles.saveBtn} onClick={() => void handleSave()} disabled={saving || uploading}>
          {saving ? "保存中..." : "保存"}
        </button>
      }
    />
  );

  return (
    <AppLayout variant="cardless" header={header}>
      <section className={styles.card}>
        <div className={styles.avatarRow}>
          <span className={styles.label}>头像</span>
          <button type="button" className={styles.avatarBtn} onClick={handleAvatarClick} disabled={uploading}>
            <Avatar src={avatar} name={nickName} size={72} />
            <span className={styles.avatarMask}>
              <CameraIcon size={18} />
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className={styles.hiddenInput}
            onChange={event => void handleAvatarSelected(event)}
          />
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>昵称</span>
          <input
            className={styles.input}
            value={nickName}
            onChange={event => setNickName(event.target.value)}
            placeholder="给自己起个好听的昵称"
            maxLength={20}
          />
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>个人介绍</span>
          <textarea
            className={styles.textarea}
            value={introduce}
            onChange={event => setIntroduce(event.target.value)}
            placeholder="介绍一下自己"
            rows={3}
            maxLength={120}
          />
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>性别</span>
          <div className={styles.radioRow}>
            {genderOptions.map(option => (
              <button
                key={option.value}
                type="button"
                className={gender === option.value ? `${styles.radio} ${styles.radioOn}` : styles.radio}
                onClick={() => setGender(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>学校</span>
          <input
            className={styles.input}
            value={school}
            onChange={event => setSchool(event.target.value)}
            placeholder="你就读或毕业的学校"
            maxLength={128}
          />
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>添加标签</span>
          <div className={styles.tagsEditor}>
            <div className={styles.tagsList}>
              {tags.map((tag, index) => (
                <div key={`${index}-${tag}`} className={styles.tagBox}>
                  <input
                    className={styles.tagInput}
                    value={tag}
                    onChange={event => handleTagChange(index, event.target.value)}
                    placeholder="填写标签"
                    maxLength={20}
                    autoFocus={!tag}
                  />
                  <button
                    type="button"
                    className={styles.removeTag}
                    onClick={() => handleRemoveTag(index)}
                    aria-label="删除标签"
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
              ))}
              <button type="button" className={styles.addTag} onClick={handleAddTag} aria-label="添加标签">
                <AddIcon size={18} />
              </button>
            </div>
            <span className={styles.tagsHint}>点击加号添加标签</span>
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.field}>
          <span className={styles.label}>生日</span>
          <div className={styles.birthdayPicker}>
            <select
              className={styles.select}
              value={birthdayYear}
              onChange={event => handleBirthdayYearChange(event.target.value)}
            >
              <option value="">年</option>
              {Array.from({ length: new Date().getFullYear() - 1899 }, (_, index) => new Date().getFullYear() - index).map(year => (
                <option key={year} value={year}>{year}年</option>
              ))}
            </select>
            <select
              className={styles.select}
              value={birthdayMonth}
              onChange={event => handleBirthdayMonthChange(event.target.value)}
            >
              <option value="">月</option>
              {Array.from({ length: 12 }, (_, index) => index + 1).map(month => (
                <option key={month} value={month}>{month}月</option>
              ))}
            </select>
            <select
              className={styles.select}
              value={birthdayDay}
              onChange={event => setBirthdayDay(event.target.value)}
            >
              <option value="">日</option>
              {Array.from({ length: daysInMonth(birthdayYear, birthdayMonth) }, (_, index) => index + 1).map(day => (
                <option key={day} value={day}>{day}日</option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </AppLayout>
  );
};

export default EditProfilePage;
