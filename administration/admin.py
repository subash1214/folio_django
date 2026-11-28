from django.contrib import admin

from .models import AdminAuditEntry


@admin.register(AdminAuditEntry)
class AdminAuditEntryAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'actor_email', 'action', 'target_type', 'target_id', 'summary')
    list_filter = ('action', 'target_type')
    search_fields = ('actor_email', 'summary')
