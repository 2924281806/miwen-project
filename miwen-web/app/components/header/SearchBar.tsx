"use client";
import { SearchOutlined } from "@ant-design/icons";
import type { FormProps } from "antd";
import { Form, Input } from "antd";
import { useRouter } from "next/navigation";
import styles from "./SearchBar.module.scss";

type FieldType = {
  keyword?: string;
};

export default function SearchBar() {
  const [form] = Form.useForm<FieldType>();
  const router = useRouter();

  const onFinish: FormProps<FieldType>["onFinish"] = (values) => {
    if (values.keyword) {
      router.push(`/search?keyword=${values.keyword}`);
      form.resetFields();
    }
  };

  return (
    <Form form={form} onFinish={onFinish} className={styles["search-form"]}>
      <Form.Item name="keyword" style={{ marginBottom: 0 }}>
        <Input
          type="text"
          placeholder="请输入搜索内容..."
          className={styles["input-search"]}
          onPressEnter={() => form.submit()}
        />
      </Form.Item>
      <SearchOutlined
        onClick={() => form.submit()}
        className={styles["search-icon"]}
      />
    </Form>
  );
}
