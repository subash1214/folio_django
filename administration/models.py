from django.db import models


class AdminAuditEntry(models.Model):
    actor_id = models.CharField(max_length=64)
    actor_email = models.CharField(max_length=254)
    action = models.CharField(max_length=80)
    target_type = models.CharField(max_length=80)
    target_id = models.CharField(max_length=100)
    summary = models.CharField(max_length=500)
    details = models.JSONField(default=dict)
    ip_address = models.CharField(max_length=64, blank=True, null=True)
    user_agent = models.CharField(max_length=300, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self):
        return f'{self.action} ({self.target_type}:{self.target_id})'


def record_audit(request, actor, action, target_type, target_id, summary, details=None):
    return AdminAuditEntry.objects.create(
        actor_id=str(actor.id),
        actor_email=actor.email or actor.username,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        summary=summary,
        details=details or {},
        ip_address=request.META.get('REMOTE_ADDR') if request else None,
        user_agent=(request.META.get('HTTP_USER_AGENT') or '')[:300] if request else None,
    )
