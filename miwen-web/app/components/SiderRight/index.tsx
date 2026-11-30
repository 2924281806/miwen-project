/* 右侧栏 */
"use client";
import { useRouterPush } from "@/app/utils/routes";
import {
  HighlightTwoTone,
  PlusOutlined,
  UserOutlined,
} from "@ant-design/icons";
import styles from "./index.module.scss";
import SearchHot from "./searchHot";

export default function SiderRight() {
  const routePush = useRouterPush();
  const handleWriteClick = () => {
    routePush("topics/write");
  };

  return (
    <div className={styles["sider-right"]}>
      {/* 创作中心卡片 */}
      <div className={styles.creationCard}>
        <div className={styles.creationHead}>
          <UserOutlined className={styles.creationIcon} />
          <span className={styles.creationTitle}>创作中心</span>
        </div>
        <div className={styles.creationBanner}>
          <div className={styles.creationText}>
            <div className={styles.creationBannerTitle}>
              开启你的觅问创作之旅
            </div>
            <div className={styles.creationBannerDesc}>
              快来成为觅问创作者吧~
            </div>
          </div>
          <HighlightTwoTone className={styles.creationMascot} />
        </div>
        <button
          type="button"
          className={styles.creationBtn}
          onClick={() => handleWriteClick()}
        >
          <PlusOutlined />
          开始创作
        </button>
      </div>
      {/* 大家都在搜卡片 */}
      <SearchHot />

      {/* 作者平台推广卡片 */}
      <div className={styles.promoCard}>
        <div className={styles.promoHead}>
          <span className={styles.badge}>¥</span>
          <span className={styles.promoTitle}>觅文作者平台</span>
        </div>
        <p className={styles.promoDesc}>
          写好故事，赚高收益！签约作者保底分成，新手扶持流量包，即刻开启你的创作之旅。
        </p>
        <button type="button" className={styles.promoBtn}>
          加入我们
        </button>
      </div>
    </div>
  );
}
