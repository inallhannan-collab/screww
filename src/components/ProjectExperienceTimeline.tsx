import React, { useState } from "react";
import {
  ProjectExperience,
  formatProjectDateRange,
  deleteContractorProject,
} from "@/services/contractorExperienceService";
import {
  Briefcase,
  Calendar,
  MapPin,
  IndianRupee,
  User,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronRight,
  ExternalLink,
  X,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogSrOnly } from "@/components/ui/dialog";
import { toast } from "sonner";

interface ProjectExperienceTimelineProps {
  projects: ProjectExperience[];
  contractorId: string;
  contractorName?: string;
  isOwner?: boolean;
  onAddProject?: () => void;
  onEditProject?: (project: ProjectExperience) => void;
  onProjectsUpdated?: () => void;
}

export const ProjectExperienceTimeline: React.FC<ProjectExperienceTimelineProps> = ({
  projects,
  contractorId,
  contractorName,
  isOwner = false,
  onAddProject,
  onEditProject,
  onProjectsUpdated,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<ProjectExperience | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteContractorProject(projectToDelete.id, contractorId);
      if (res.success) {
        toast.success("Project removed from your timeline");
        if (onProjectsUpdated) onProjectsUpdated();
      } else {
        toast.error(res.error || "Failed to delete project");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete project");
    } finally {
      setIsDeleting(false);
      setProjectToDelete(null);
    }
  };

  return (
    <section id="experience-timeline-section" className="space-y-4 pt-1">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight">
              Project Experience
            </h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200">
              {projects.length} {projects.length === 1 ? "Project" : "Projects"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
            Verified past construction, renovation, and professional milestones.
          </p>
        </div>

        {isOwner && onAddProject && (
          <Button
            type="button"
            size="sm"
            onClick={onAddProject}
            className="self-start sm:self-auto bg-neutral-900 text-white hover:bg-black font-bold text-xs gap-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Project
          </Button>
        )}
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-6 shadow-xs">
        {projects.length === 0 ? (
          isOwner ? (
            /* Graceful Owner Empty State */
            <div className="py-10 px-4 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center">
                <Briefcase className="h-6 w-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-sm font-bold text-neutral-900">No project experience added yet</h3>
                <p className="text-xs text-neutral-500">
                  Showcase previous client builds, residential houses, or renovations to help prospective clients understand your track record.
                </p>
              </div>
              {onAddProject && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onAddProject}
                  className="bg-neutral-900 text-white hover:bg-black font-bold text-xs gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Your First Project
                </Button>
              )}
            </div>
          ) : (
            /* Visitor / Homeowner Empty State */
            <div className="py-8 px-4 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-xl bg-neutral-100 text-neutral-500 flex items-center justify-center">
                <Briefcase className="h-6 w-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-sm font-bold text-neutral-900">Project experience timeline coming soon</h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  {contractorName || "This professional"} has not added their past projects and construction history yet.
                </p>
              </div>
            </div>
          )
        ) : (
          /* Vertical Timeline */
          <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-2 sm:before:left-3 before:top-2 before:bottom-2 before:w-[2px] before:bg-neutral-200">
            {projects.map((project, idx) => {
              const dateRange = formatProjectDateRange(
                project.start_month,
                project.start_year,
                project.end_month,
                project.end_year,
                project.is_ongoing
              );

              return (
                <div key={project.id || idx} className="relative group">
                  {/* Timeline Dot */}
                  <div
                    className={`absolute -left-6 sm:-left-8 top-1 w-4 h-4 rounded-full border-2 bg-white flex items-center justify-center transition-all ${
                      project.is_ongoing
                        ? "border-emerald-600 ring-4 ring-emerald-50"
                        : "border-neutral-900 ring-2 ring-neutral-100"
                    }`}
                  >
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${
                        project.is_ongoing ? "bg-emerald-600 animate-pulse" : "bg-neutral-900"
                      }`}
                    />
                  </div>

                  {/* Project Card */}
                  <div className="rounded-xl border border-neutral-200/90 bg-neutral-50/40 p-4 sm:p-5 hover:bg-neutral-50 hover:border-neutral-300 transition-all space-y-3">
                    {/* Header Row: Title, Type & Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-bold text-neutral-900">
                            {project.project_title}
                          </h3>
                          {project.is_ongoing && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                              Present &bull; Ongoing
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                          <span className="font-semibold text-neutral-800">{project.project_type}</span>
                          <span className="text-neutral-300">&bull;</span>
                          <span className="inline-flex items-center gap-1 text-neutral-500 font-medium">
                            <Calendar className="h-3 w-3" /> {dateRange}
                          </span>
                        </div>
                      </div>

                      {/* Owner Actions (Edit & Delete) */}
                      {isOwner && (
                        <div className="flex items-center gap-1 self-end sm:self-auto shrink-0">
                          {onEditProject && (
                            <button
                              type="button"
                              onClick={() => onEditProject(project)}
                              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-white border border-transparent hover:border-neutral-200 transition-colors"
                              title="Edit project"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setProjectToDelete(project)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-colors"
                            title="Delete project"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Metadata chips: Location, Budget, Client Name */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {project.project_location && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 bg-white border border-neutral-200 px-2 py-0.5 rounded-md">
                          <MapPin className="h-3 w-3 text-neutral-400" />
                          {project.project_location}
                        </span>
                      )}

                      {project.project_budget !== null && project.project_budget !== undefined && Number(project.project_budget) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 bg-white border border-neutral-200 px-2 py-0.5 rounded-md">
                          <IndianRupee className="h-3 w-3 text-neutral-400" />
                          ₹{Number(project.project_budget).toLocaleString("en-IN")}
                        </span>
                      )}

                      {project.client_name && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 bg-white border border-neutral-200 px-2 py-0.5 rounded-md">
                          <User className="h-3 w-3 text-neutral-400" />
                          Client: {project.client_name}
                        </span>
                      )}
                    </div>

                    {/* Description */}
                    {project.description && (
                      <p className="text-xs sm:text-sm text-neutral-700 whitespace-pre-line leading-relaxed font-normal">
                        {project.description}
                      </p>
                    )}

                    {/* Project Photos Gallery */}
                    {project.project_images && project.project_images.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <p className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                          Project Gallery ({project.project_images.length})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {project.project_images.map((img, photoIdx) => (
                            <button
                              key={photoIdx}
                              type="button"
                              onClick={() => setSelectedImage(img)}
                              className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200/80 bg-neutral-100 hover:opacity-90 group/photo cursor-pointer text-left"
                            >
                              <img
                                src={img}
                                alt={`${project.project_title} photo ${photoIdx + 1}`}
                                className="w-full h-full object-cover group-hover/photo:scale-105 transition-transform duration-200"
                              />
                              <div className="absolute inset-0 bg-black/0 group-hover/photo:bg-black/20 transition-colors flex items-center justify-center">
                                <span className="opacity-0 group-hover/photo:opacity-100 bg-black/70 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md transition-opacity">
                                  View
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox Modal for enlarged project photos */}
      <Dialog open={Boolean(selectedImage)} onOpenChange={(open) => !open && setSelectedImage(null)}>
        <DialogContent className="max-w-3xl p-2 bg-black/95 border-none text-white overflow-hidden rounded-2xl">
          <DialogSrOnly title="Project photo" description="Enlarged project photo." />
          <div className="relative flex items-center justify-center p-2">
            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              className="absolute top-2 right-2 z-10 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
            {selectedImage && (
              <img
                src={selectedImage}
                alt="Enlarged project view"
                className="max-h-[80vh] w-auto max-w-full object-contain rounded-lg"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(projectToDelete)} onOpenChange={(open) => !open && setProjectToDelete(null)}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl border border-neutral-200 p-5">
          <DialogSrOnly title="Delete project experience" description="Confirm that you want to delete this project experience." />
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900">Delete Project Experience?</h3>
              <p className="text-xs text-neutral-500 mt-1">
                Are you sure you want to remove &ldquo;{projectToDelete?.project_title}&rdquo; from your professional timeline? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProjectToDelete(null)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
              >
                {isDeleting ? "Deleting..." : "Delete Project"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default ProjectExperienceTimeline;

