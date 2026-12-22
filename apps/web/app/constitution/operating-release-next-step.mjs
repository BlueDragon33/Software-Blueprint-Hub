// Read-only guidance from the current canonical record and revision-keyed
// results returned by the existing verifier. Never used to authorize writes.
const step=(id,title,owner,detail)=>Object.freeze({id,title,owner,detail});
const review=step("REVIEW_AND_INTEGRATE","Nghiệm thu đúng bản mã","Người nghiệm thu độc lập và người tích hợp có quyền","Dùng PR hiện có. Chưa có nguồn được Hub tiếp nhận; CI phát triển hoặc kiểm thử cục bộ không thay review.");
const fullGate=step("LOAD_FULL_GATE","Kiểm bằng chứng Full Gate","BP-00","Đọc kết quả trên đúng nguồn đã tiếp nhận. Nếu chưa có kết quả hợp lệ, kiểm đường phát hành đã được phép; không chạy lại CI chỉ để lấy mã.");
const compare=step("VERIFY_FINAL_EVIDENCE","Kiểm bằng chứng phát hành","BP-00","Đọc Full Gate đã ghim cho bản đã phê chuẩn, không nhập lại mã từ hồ sơ cũ.");
export function nextOperatingReleaseStep({state,admitted,reviewedSource,stageProof,publicationProof,onTargetRuntime}){
  switch(state){
    case "draft":
      if(!admitted)return reviewedSource
        ?step("ADMIT_REVIEWED_SOURCE","Tiếp nhận nguồn đã xác minh","System Owner","Kiểm commit và mã xác thực vừa đọc trên bản ghi này rồi tiếp nhận; chưa được phép Publish.")
        :review;
      return stageProof?step("RECORD_IMPACT","Đọc và ghi phân tích tác động","System Owner","Dùng Full Gate vừa xác minh cho bản ghi này; vẫn cần kết luận tác động."):fullGate;
    case "impact-reviewed":
      return stageProof
        ?step("RECORD_MIGRATION","Đọc và ghi phương án chuyển đổi","System Owner","Tái dùng bằng chứng đã khớp, đánh giá riêng cách chuyển và quay lui.")
        :step("REUSE_IMPACT_EVIDENCE","Đọc lại bằng chứng từ bước tác động","BP-00","Dùng cùng gói đã được kiểm cho phân tích tác động; không tạo một lượt CI mới.");
    case "migration-ready":
      return step("OPEN_RATIFICATION","Mở bước phê chuẩn","System Owner","Ảnh hưởng và phương án chuyển đổi đã được ghi. Mở bước này chưa phải phê chuẩn.");
    case "ratification-ready":
      return step("OWNER_RATIFICATION","Quyết định phê chuẩn","System Owner","Xem đúng bản mã và bằng chứng trên hồ sơ này. Quyết định không cấp quyền Production.");
    case "ratified":
      if(!publicationProof)return compare;
      return onTargetRuntime
        ?step("VERIFY_AND_RECORD","Xác minh và ghi nhận kích hoạt","System Owner","Đã thấy phiên bản đích; nút ghi nhận vẫn phải kiểm đúng mã nguồn và bản đang chạy.")
        :step("AUTHORIZED_ROLLOUT","Triển khai theo quyền phát hành riêng","Đầu mối phát hành","Bản đích chưa chạy ở đây. Dùng quy trình phát hành hiện có; không coi phê chuẩn là quyền đổi Production.");
    case "published":
    case "verified":
      return step("CANONICAL_RECORDED","Hồ sơ đã ghi nhận","BP-00","Đọc kết quả đã lưu. Không ghi lại; trạng thái hồ sơ không cấp quyền triển khai ứng dụng.");
    case "rejected":
      return step("REJECTED","Hồ sơ đã bị từ chối","System Owner","Giữ nguyên kết luận đã lưu; không tiếp tục phát hành từ hồ sơ này.");
    default:
      return step("STATUS_UNVERIFIED","Chưa xác minh được bước kế tiếp","BP-00","Đọc lại bản ghi chuẩn. Không thực hiện thao tác được bảo vệ từ chỉ dẫn này.");
  }
}
