import Breadcrumbs from "./Breadcrumbs";

const UserPageHeader = ({
  breadcrumbs = [],
  title,
  subtitle,
  actions,
  titleAs: TitleTag = "h1",
  className = "",
}) => (
  <div
    className={`flex flex-col gap-4 md:flex-row md:items-center md:justify-between ${className}`}
  >
    <div className="min-w-0">
      <Breadcrumbs items={breadcrumbs} />
      <TitleTag className="user-page-title text-gray-900">{title}</TitleTag>
      {subtitle && (
        <p className="user-page-subtitle mt-1 text-slate-500">{subtitle}</p>
      )}
    </div>
    {actions}
  </div>
);

export default UserPageHeader;
