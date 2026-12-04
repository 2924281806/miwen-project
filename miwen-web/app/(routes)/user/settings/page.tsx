// app/settings/profile/page.tsx
"use client";
import {
  getMyUser,
  updatePassword,
  updateProfile,
  uploadImage,
} from "@/app/lib/api";
import { useUserStore } from "@/app/store/userStore";
import type { UserInfo } from "@/app/types/user";
import { getCroppedImg } from "@/app/utils/crop";
import { FormOutlined, UserOutlined } from "@ant-design/icons";
import type { UploadProps } from "antd";
import {
  Avatar,
  Button,
  Card,
  Form,
  Input,
  Layout,
  message,
  Modal,
  Slider,
  Space,
  Upload,
} from "antd";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Cropper from "react-easy-crop";
import styles from "./settings.module.scss";

const { Sider, Content } = Layout;
const { TextArea } = Input;

type ProfileForm = {
  nickname: string;
  username: string;
  signature: string;
  avatar: string;
  email: string;
};

type PasswordForm = {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
};

// 侧边菜单
const menuItems = [
  { key: "profile", label: "个人资料" },
  { key: "password", label: "修改密码" },
];

const ProfilePage = () => {
  const [form] = Form.useForm<ProfileForm>();
  const [passwordForm] = Form.useForm<PasswordForm>();
  const [loading, setLoading] = useState(false);
  const [activeMenu, setActiveMenu] = useState("profile");
  const router = useRouter();
  // 头像裁剪相关
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<null | any>(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  // ✅ 保存原图File和原图名称
  const [originFile, setOriginFile] = useState<File | null>(null);
  const setUserInfo = useUserStore((state) => state.setUserInfo);

  useEffect(() => {
    init();
  }, []);
  const init = async () => {
    const res = await getMyUser();
    if (res.code !== 200) {
      message.error(res.msg || "获取用户信息失败，请稍后重试");
      return;
    }
    setUserInfo(res.data as UserInfo);
    form.setFieldsValue(res.data as ProfileForm);
    setAvatarUrl(res.data?.avatar || "");
  };
  const onCropComplete = useCallback(
    (_croppedArea: any, croppedAreaPixels: any) => {
      setCroppedAreaPixels(croppedAreaPixels);
    },
    [],
  );

  // 选择图片
  const handleAvatarChange: UploadProps["onChange"] = (info) => {
    const file = info.file.originFileObj;
    if (!file) return;
    setOriginFile(file);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      setAvatarSrc(reader.result as string);
      setAvatarModalOpen(true);
    };
  };

  // 确认裁剪上传（这里调用你的后端OSS中转接口）
  const confirmCrop = async () => {
    if (!croppedAreaPixels) return;
    const blob = await getCroppedImg(
      avatarSrc,
      croppedAreaPixels,
      originFile?.name || "",
    );
    const formData = new FormData();
    formData.append("file", blob);
    const res = await uploadImage(formData);
    if (res.code !== 200) {
      message.error(res.msg || "上传头像失败，请稍后重试");
      return;
    }
    message.success("头像上传成功");
    setAvatarUrl(res.data || "");
    setAvatarModalOpen(false);
  };

  const renderContent = () => {
    switch (activeMenu) {
      case "profile":
        return <ProfilePanel />;
      case "password":
        return <PasswordPanel />;
      default:
        return null;
    }
  };

  const renderIcon = (key: string) => {
    switch (key) {
      case "profile":
        return <UserOutlined />;
      case "password":
        return <FormOutlined />;
      default:
        return null;
    }
  };

  // 提交表单
  const handleSubmit = async (values: ProfileForm) => {
    setLoading(true);
    try {
      const params = {
        nickname: values.nickname,
        signature: values.signature,
        avatar: avatarUrl,
      };
      const res = await updateProfile(params);
      if (res.code !== 200) {
        message.error(res.msg || "保存失败，请稍后重试");
        return;
      }
      init();
      message.success("资料保存成功，正在跳转个人主页");
      router.push(`/user/${res.data?.uid}`);
    } catch (e) {
      message.error("保存失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  // 个人资料面板
  const ProfilePanel = () => {
    return (
      <div>
        {/* 头像区域 */}
        <div className={styles.avatarContainer}>
          <div className={styles.avatarPreview}>
            {avatarUrl ? (
              <img className={styles.avatarImg} src={avatarUrl} alt="avatar" />
            ) : (
              <Avatar size={120} icon={<UserOutlined />} alt="avatar" />
            )}
            <Upload
              showUploadList={false}
              onChange={handleAvatarChange}
              accept="image/png,image/jpeg,image/webp"
            >
              <div className={`${styles.avatarHover} avatar-hover`}>
                更换头像
              </div>
            </Upload>
          </div>
          <div className={styles.avatarTip}>支持 JPG / PNG / WebP，最大2MB</div>
        </div>
        <Form
          className={styles.profileForm}
          labelCol={{ flex: "100px" }}
          form={form}
          labelAlign="end"
          layout="horizontal"
          onFinish={handleSubmit}
        >
          <Form.Item
            label="昵称："
            name="nickname"
            rules={[
              { required: true, min: 2, max: 20, message: "昵称2-20字符" },
            ]}
          >
            <Input placeholder="请输入昵称" size="large" />
          </Form.Item>

          <Form.Item label="用户名：" name="username">
            <Input disabled size="large" />
          </Form.Item>

          <Form.Item label="邮箱：" name="email">
            <Input disabled size="large" />
          </Form.Item>

          <Form.Item label="个人简介：" name="signature">
            <TextArea
              size="large"
              rows={4}
              maxLength={200}
              placeholder="介绍自己，最多200字"
              showCount
            />
          </Form.Item>

          <Form.Item className={styles.submitButton}>
            <Space>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存修改
              </Button>
              <Button>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </div>
    );
  };
  const handlePasswordSubmit = async (values: {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    setLoading(true);
    try {
      const params = {
        old_password: values.oldPassword,
        new_password: values.newPassword,
        confirm_password: values.confirmPassword,
      };
      const res = await updatePassword(params);
      if (res.code !== 200) {
        message.error(res.msg || "保存失败，请稍后重试");
        return;
      }
      message.success("密码更新成功，正在跳转登录页");
      router.push("/login");
    } catch (e) {
      message.error("保存失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  };
  // 修改密码面板
  const PasswordPanel = () => {
    return (
      <div>
        <h2 className={styles.updateTitle}>修改密码</h2>
        <Form
          className={styles.updateForm}
          form={passwordForm}
          layout="horizontal"
          labelCol={{ flex: "100px" }}
          labelAlign="end"
          onFinish={handlePasswordSubmit}
        >
          <Form.Item
            label="旧密码："
            name="oldPassword"
            rules={[{ required: true, message: "请输入旧密码" }]}
          >
            <Input.Password size="large" placeholder="请输入旧密码" />
          </Form.Item>
          <Form.Item
            label="新密码："
            name="newPassword"
            rules={[{ required: true, message: "请输入新密码" }]}
          >
            <Input.Password size="large" placeholder="请输入新密码" />
          </Form.Item>
          <Form.Item
            label="确认新密码："
            name="confirmPassword"
            rules={[{ required: true, message: "请确认新密码" }]}
          >
            <Input.Password size="large" placeholder="请确认新密码" />
          </Form.Item>

          <Form.Item className={styles.submitButton}>
            <Space>
              <Button type="primary" htmlType="submit" loading={loading}>
                保存修改
              </Button>
              <Button>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </div>
    );
  };

  return (
    <Layout className={styles.layout}>
      <Sider className={styles.sider} width={220}>
        <div className={styles.siderContent}>
          <p className={styles.siderTitle}>账号设置</p>
          {menuItems.map((item) => (
            <div
              className={`${styles.siderItem} ${activeMenu === item.key ? styles.siderHover : styles.siderActive}`}
              key={item.key}
              onClick={() => setActiveMenu(item.key)}
            >
              <span className={styles.userIcon}>{renderIcon(item.key)}</span>
              {item.label}
            </div>
          ))}
        </div>
      </Sider>
      <Content className={styles.content}>
        <Card className={styles.card}>{renderContent()}</Card>
      </Content>

      {/* 头像裁剪弹窗 */}
      <Modal
        open={avatarModalOpen}
        title="裁剪头像"
        width={480}
        onCancel={() => setAvatarModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setAvatarModalOpen(false)}>
            取消
          </Button>,
          <Button key="ok" type="primary" onClick={confirmCrop}>
            确认
          </Button>,
        ]}
      >
        <div className={styles.cropContainer}>
          <Cropper
            image={avatarSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
          />
        </div>
        <Slider
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={setZoom}
          className={styles.zoomSlider}
        />
      </Modal>
    </Layout>
  );
};
export default ProfilePage;
