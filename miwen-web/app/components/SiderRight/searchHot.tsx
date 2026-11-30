"use client";
import { getHotPostList } from "@/app/lib/api";
import { CreatePostDto } from "@/app/types/topic";
import { FireFilled } from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./index.module.scss";

export default function Search() {
  const router = useRouter();
  /** 根据标签返回样式类名 */
  const tagClass = (tag: string) => {
    if (tag === "热") return styles.tagHot;
    if (tag === "新") return styles.tagNew;
    if (tag === "活") return styles.tagLive;
    return "";
  };
  const [hotPostList, setHotPostList] = useState<CreatePostDto[]>([]);
  useEffect(() => {
    const init = async () => {
      const hotPostRes = await getHotPostList();
      if (hotPostRes?.code === 200) {
        hotPostRes.data.length > 0 && (hotPostRes.data[0].tag = "热");
        hotPostRes.data.length > 1 && (hotPostRes.data[1].tag = "新");
        hotPostRes.data.length > 2 && (hotPostRes.data[2].tag = "活");
        setHotPostList(hotPostRes?.data || []);
      }
    };
    init();
  }, []);

  return (
    <div className={styles.sideCard}>
      <div className={styles.sideHead}>
        <FireFilled className={styles.icon} />
        <span className={styles.sideTitle}>大家都在搜</span>
      </div>
      <div>
        {hotPostList.map((item) => (
          <div key={item.id} className={styles.searchItem}>
            <span className={styles.dot} />
            <span
              className={styles.keyword}
              onClick={() => router.push(`/topics/${item.topic_id}`)}
            >
              {item.title}
            </span>
            <span className={styles.hotness}>{item.votes}热度</span>
            <span className={`${tagClass(item.tag || "")} ${styles.tag}`}>
              {item.tag || ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
